import { describe, expect, it } from 'vitest'
import type { CartLine } from './cart'
import { fileName, invoicePaper, paperMessage, quotePaper, wrap } from './documents'
import { HttpError } from './http'
import type { Client, Product, Quote, Sale, SaleItem, SaleReturn } from './model'
import { describePending, editQuote, quoteEditEntry, quoteEntry, saleEntry, withPending, type Entry, type ShopTables } from './outbox'
import { renderPaper } from './pdf'
import { conversionWarnings, isExpired, searchQuotes, stateOf } from './quotes'
import { pushPending } from './sync'

const who = { userId: 'moi', shopId: 'boutique' }
const product = (id: string, price: number, quantity: number) => ({ id, name: id, price, quantity, low_stock_threshold: 5 }) as Product
const products = [product('a', 1000, 10), product('b', 500, 3)]
const empty: ShopTables = { products, clients: [], sales: [], sale_items: [], sale_returns: [], chat_messages: [], quotes: [], quote_items: [], product_costs: [], sale_item_costs: [], inventory_sessions: [], inventory_counts: [] }
const cart: CartLine[] = [
  { productId: 'a', name: 'Câble', listPrice: 1000, unitPrice: 1000, quantity: 2 },
  { productId: 'b', name: 'Prise', listPrice: 500, unitPrice: 400, quantity: 1 },
]
const buyer = { lastname: ' Said ', firstname: 'Awa', phone: '321 00 01', address: 'Moroni', email: '' }
const day = new Date(2026, 11, 31, 14, 32)
const { quote, entry } = quoteEntry(who, cart, products, buyer, day)
const shop = { id: 'boutique', name: 'Quincaillerie du Port', address: 'Moroni', phone: '321 11 11', email: null }
const q = (change: Partial<Quote>): Quote => ({ ...quote, ...change })

describe('devis', () => {
  it('part en brouillon, valable 30 jours, sans toucher au stock ni créer de vente', () => {
    expect(entry.send.map((s) => s.path)).toEqual(['clients', 'quotes', 'quote_items'])
    expect(entry.send[1]!.body).toMatchObject({ shop_id: 'boutique', seller_id: 'moi', status: 'draft', total_price: 2400, valid_until: '2027-01-30', converted_sale_id: null })
    expect(entry.send[2]!.body).toMatchObject([{ quote_id: quote.id, list_price: 1000 }, { list_price: 500, unit_price: 400, total_price: 400 }])
    expect(JSON.stringify(entry.send)).not.toContain('updated_at')
    const seen = withPending(empty, [entry])
    expect([seen.quotes.length, seen.quote_items.length, seen.sales.length]).toEqual([1, 2, 0])
    expect(seen.products).toBe(products)
  })
  it('expire le lendemain du dernier jour, sauf converti ou refusé', () => {
    expect(isExpired(quote, new Date(2027, 0, 30, 23, 59))).toBe(false)
    expect(isExpired(quote, new Date(2027, 0, 31))).toBe(true)
    expect(isExpired(q({ status: 'converted' }), new Date(2028, 0, 1))).toBe(false)
    expect([stateOf(q({ status: 'accepted' }), day), stateOf(q({ status: 'sent' }), day), stateOf(q({ status: 'rejected' }), new Date(2028, 0, 1))]).toEqual(['accepted', 'draft', 'rejected'])
  })
  it('se retrouve par référence, client et statut', () => {
    const list = [q({ id: '3f2a9c1b-x', client_id: 'c', valid_until: null }), q({ id: '77777777-x', status: 'rejected' })]
    const clients = new Map([['c', 'Awa Saïd']])
    const ids = (state: Parameters<typeof searchQuotes>[1], text: string) => searchQuotes(list, state, text, clients).map((x) => x.id[0])
    expect([ids(null, 'DEV-3F2A'), ids(null, 'said'), ids('rejected', ''), ids('draft', '777')]).toEqual([['3'], ['3'], ['7'], []])
  })
  it("prévient avant la conversion, en comptant les deux lignes d'un même article", () => {
    const item = { ...entry.rows.quote_items![1]!, quantity: 2 }
    expect(conversionWarnings(q({ valid_until: null }), [item, { ...item, unit_price: 300 }], products)).toEqual(['Prise : 3 en stock pour 4 demandés.'])
    expect(conversionWarnings(q({ valid_until: '2020-01-05' }), [item], [])).toEqual(['Ce devis a expiré le 05/01/2020.', "Prise n'existe plus dans le catalogue."])
  })
})

describe('conversion en vente', () => {
  const { id, entry: sale } = saleEntry(who, cart, products, 'virement', null, day, quote)
  it('envoie la vente avant de marquer le devis converti', () => {
    expect(sale.send.map((s) => `${s.method} ${s.path}`)).toEqual(['POST sales', 'POST sale_items', 'POST audit_log', `PATCH quotes?id=eq.${quote.id}&status=neq.converted`])
    expect(sale.send[0]!.body).toMatchObject({ source_quote_id: quote.id, client_id: quote.client_id, total_price: 2400 })
    const seen = withPending(empty, [entry, sale])
    expect(seen.quotes[0]).toMatchObject({ status: 'converted', converted_sale_id: id })
    expect(seen.products.map((p) => p.quantity)).toEqual([8, 2])
  })
  it('ne change plus un devis converti', () => {
    const done = q({ status: 'converted', converted_sale_id: 'x' })
    expect(editQuote(done, { id: quote.id, change: { status: 'rejected' } })).toBe(done)
    expect(withPending({ ...empty, quotes: [quote] }, [quoteEditEntry(quote.id, { deleted_at: 'x' })]).quotes).toEqual([])
  })
  it('déjà converti ailleurs : la vente en double est retirée, une autre erreur la garde', async () => {
    const run = async (message: string) => {
      const calls: string[] = []
      const log = (name: string) => async () => { calls.push(name) }
      await pushPending({ pending: async () => [sale as Entry], settle: log('settle'), drop: log('drop'), markRejected: log('rejected') }, true, async () => { throw new HttpError(409, message) })
      return calls
    }
    expect(await run('duplicate key value violates unique constraint "sales_source_quote_uniq"')).toEqual(['drop'])
    expect(await run('autre conflit')).toEqual(['rejected'])
  })
  it('se compte en devis, sans s de trop', () => expect(describePending([entry, quoteEditEntry('x', {}), sale])).toBe('1 vente et 2 devis'))
})

describe('documents', () => {
  const client = entry.rows.clients![0] as Client
  const around = { shop, client, seller: 'Ali Moussa' }
  const quoted = quotePaper(quote, entry.rows.quote_items!, around)
  const { rows } = saleEntry(who, cart, products, 'espece', buyer, day).entry
  const sold = rows.sales![0] as Sale
  const items = rows.sale_items as SaleItem[]
  const back = { sale_id: sold.id, sale_item_id: items[0]!.id, quantity: 1, refund_amount: 1000 } as SaleReturn

  it('la facture déduit les retours', () => {
    const p = invoicePaper(sold, items, [back, { ...back, sale_id: 'autre', sale_item_id: 'autre' }], around)
    expect([p.refunded, p.lines[0]!.returned, p.lines[1]!.returned]).toEqual([1000, 1, 0])
    expect(paperMessage(p)).toBe(`Bonjour Awa, voici votre facture n° ${p.ref} de Quincaillerie du Port, d'un montant de 1\u00a0400 KMF. Merci pour votre achat !`)
    expect(fileName(p)).toBe(`Facture_${p.ref}_2026-12-31.pdf`)
  })
  it('le message du devis donne sa validité', () => {
    expect(paperMessage(quoted)).toContain("Il est valable jusqu'au 30/01/2027.")
    expect(paperMessage({ ...quoted, client: null, validUntil: null })).toMatch(/^Bonjour, voici votre devis DEV-.* KMF\.$/)
  })
  it('coupe les textes trop longs', () => {
    const size = (s: string) => s.length
    expect(wrap('un deux trois', 7, size)).toEqual(['un deux', 'trois'])
    expect(wrap('abcdefghij', 4, size)).toEqual(['abcd', 'efgh', 'ij'])
    expect(wrap('un deux trois', 7, size, 1)).toEqual(['un deu…'])
    expect(wrap('', 7, size)).toEqual([''])
  })
  it('crée un vrai PDF, sur plusieurs pages si besoin, même avec des lettres inconnues de la police', () => {
    const pdf = (p: typeof quoted) => new TextDecoder('latin1').decode(renderPaper(p))
    const pages = (s: string) => s.match(/\/Type \/Page\b(?!s)/g)?.length
    expect(pdf(quoted).slice(0, 5)).toBe('%PDF-')
    expect(pages(pdf(quoted))).toBe(1)
    expect(pages(pdf({ ...quoted, lines: Array.from({ length: 60 }, () => quoted.lines[1]!) }))).toBe(4)
    expect(pages(pdf({ ...quoted, client: { ...client, firstname: 'سعيد 😀' } }))).toBe(1)
  })
})
