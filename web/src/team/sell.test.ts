import { describe, expect, it } from 'vitest'
import { addLine, cartTotal, needsConfirmation, parsePrice, setPrice, setQuantity, type CartLine } from './cart'
import { byDay, dayLabel, searchSales, thread, visibleSales } from './days'
import { HttpError, NetworkError } from './http'
import type { ChatMessage, Product, Sale, SaleReturn } from './model'
import { describePending, messageEntry, retractEntry, returnEntry, saleEntry, withPending, type Entry, type Send, type ShopTables } from './outbox'
import { filterProducts, findByQr } from './stock'
import { pushPending } from './sync'

const who = { userId: 'moi', shopId: 'boutique' }
const product = (id: string, price: number, quantity: number, name = id) =>
  ({ id, name, category: 'Câbles', price, quantity, low_stock_threshold: 5, qr_code: `QR-${id}` }) as Product
const line = (productId: string, unitPrice: number, quantity: number, listPrice = unitPrice): CartLine => ({ productId, name: productId, listPrice, unitPrice, quantity })
const empty: ShopTables = { products: [product('a', 1000, 10), product('b', 500, 3)], clients: [], sales: [], sale_items: [], sale_returns: [], chat_messages: [], quotes: [], quote_items: [], product_costs: [], sale_item_costs: [], inventory_sessions: [], inventory_counts: [] }

it("scan : l'article du code exact, jamais un code vide", () => {
  const list = [product('a', 1, 1), { ...product('b', 1, 1), qr_code: null }, { ...product('c', 1, 1), qr_code: '' }]
  expect(findByQr(list, ' QR-a ')?.id).toBe('a')
  expect([findByQr(list, 'qr-a'), findByQr(list, ''), findByQr(list, 'QR')]).toEqual([undefined, undefined, undefined])
})

describe('panier', () => {
  it('réunit le même article au même prix et respecte le stock', () => {
    const one = addLine([], line('a', 1000, 2), 10)
    const two = addLine('lines' in one ? one.lines : [], line('a', 1000, 3), 10)
    expect(two).toEqual({ lines: [line('a', 1000, 5)] })
    const deal = addLine([line('a', 1000, 5)], line('a', 900, 5, 1000), 10)
    expect('lines' in deal && deal.lines).toHaveLength(2)
    expect(addLine([line('a', 1000, 5)], line('a', 900, 6, 1000), 10)).toEqual({ error: 'Stock insuffisant : 5 disponibles' })
    expect(addLine([], line('a', 1000, 1), 0)).toEqual({ error: 'Plus de stock disponible' })
    expect(addLine([], line('a', 1000, 0), 9)).toEqual({ error: 'Quantité invalide' })
  })
  it('change une quantité, une ligne à zéro disparaît', () => {
    const cart = [line('a', 1000, 2), line('a', 900, 3, 1000)]
    expect(setQuantity(cart, cart[0]!, 99, 10)[0]!.quantity).toBe(7)
    expect(setQuantity(cart, cart[0]!, 0, 10)).toEqual([cart[1]])
  })
  it('négocie une ligne et fusionne deux lignes au même prix', () => {
    const cart = [line('a', 1000, 2), line('a', 900, 3, 1000)]
    expect(setPrice(cart, cart[0]!, 900)).toEqual([line('a', 900, 5, 1000)])
    expect(needsConfirmation(1000, 800)).toBe(false)
    expect(needsConfirmation(1000, 799)).toBe(true)
  })
  it('lit un prix tapé à la main, sans erreur d\'arrondi', () => {
    expect(['1 500,50', '900', '', '12,3,4', '-5', ','].map(parsePrice)).toEqual([1500.5, 900, null, null, null, null])
    expect(cartTotal([line('a', 0.1, 3), line('b', 1000, 2)])).toBe(2000.3)
  })
})

describe('vente enregistrée sur l\'appareil', () => {
  const client = { lastname: ' Said ', firstname: 'Awa', phone: '', address: '', email: '' }
  const { id, entry } = saleEntry(who, [line('a', 1000, 2), line('b', 400, 1, 500)], empty.products, 'espece', client)
  const body = (path: string) => entry.send.find((s) => s.path === path)!.body as Record<string, unknown>

  it('envoie le client, la vente, ses lignes puis le journal, sans jamais envoyer le stock', () => {
    expect(entry.send.map((s) => s.path)).toEqual(['clients', 'sales', 'sale_items', 'audit_log'])
    expect(body('sales')).toMatchObject({ id, shop_id: 'boutique', seller_id: 'moi', total_price: 2400, payment_method: 'espece', has_negotiation: true })
    expect(body('clients')).toMatchObject({ lastname: 'Said' })
    expect(body('sale_items')).toMatchObject([{ sale_id: id, quantity: 2, list_price: 1000 }, { list_price: 500, unit_price: 400, total_price: 400 }])
    expect(body('audit_log')).toMatchObject([{ operation: 'Vente', old_value: 'Stock: 10', new_value: 'Stock: 8' }, { operation: 'Vente (Négocié: 500 -> 400)' }])
    expect(JSON.stringify(entry.send)).not.toContain('updated_at')
  })
  it('se voit tout de suite, stock compris', () => {
    const seen = withPending(empty, [entry])
    expect(seen.products.map((p) => p.quantity)).toEqual([8, 2])
    expect(seen.sales.map((s) => s.id)).toEqual([id])
    expect(empty.products[0]!.quantity).toBe(10)
  })
  it('ne compte pas le stock deux fois si le serveur l\'a déjà reçue', () => {
    const received = { ...empty, products: [product('a', 1000, 8), product('b', 500, 2)], sales: entry.rows.sales!, sale_items: entry.rows.sale_items! }
    const seen = withPending(received, [entry])
    expect(seen.products.map((p) => p.quantity)).toEqual([8, 2])
    expect(seen.sales).toHaveLength(1)
  })
  it('garde le prix catalogue du moment de la vente', () => {
    const changed = saleEntry(who, [line('a', 1000, 1)], [product('a', 1200, 10)], 'virement', null).entry
    expect(changed.rows.sale_items![0]).toMatchObject({ list_price: 1200, unit_price: 1000 })
    expect(changed.rows.sales![0]).toMatchObject({ has_negotiation: true, client_id: null })
  })
  it('un retour remet le stock et rembourse le prix payé', () => {
    const back = returnEntry(who, entry.rows.sale_items![1]!, 1, 2, [])
    expect(back.rows.sale_returns![0]).toMatchObject({ quantity: 1, refund_amount: 400, sale_id: id, created_by: 'moi' })
    expect(withPending(empty, [entry, back]).products[1]!.quantity).toBe(3)
  })
})

describe('envoi de la file', () => {
  const queue = (...entries: Entry[]) => {
    const list = entries.map((e, i) => ({ ...e, seq: i + 1 }))
    return {
      list, settled: [] as number[],
      pending: async function () { return [...this.list] },
      settle: async function (e: Entry) { this.settled.push(e.seq!); this.list = this.list.filter((x) => x.seq !== e.seq) },
      markRejected: async function (e: Entry, error: string) { this.list = this.list.map((x) => (x.seq === e.seq ? { ...x, error } : x)) },
      drop: async function () { throw new Error('rien à abandonner ici') },
    }
  }
  const sale = () => saleEntry(who, [line('a', 1000, 1)], empty.products, 'espece', null).entry

  it('garde tout et s\'arrête quand le réseau coupe', async () => {
    const q = queue(sale(), sale())
    let calls = 0
    const cut = async () => { if (++calls === 2) throw new NetworkError('coupure') }
    await expect(pushPending(q, true, cut)).rejects.toBeInstanceOf(NetworkError)
    expect([q.list.length, calls]).toEqual([2, 2])
    const sent: Send[] = []
    await pushPending(q, true, async (s) => sent.push(s))
    expect([q.settled, q.list.length, sent.length]).toEqual([[1, 2], 0, 6])
  })
  it('garde une vente refusée sans bloquer les suivantes', async () => {
    const [bad, good] = [sale(), sale()]
    const q = queue(bad, good)
    const id = bad.rows.sales![0]!.id
    const send = async (s: Send) => { if (JSON.stringify(s.body).includes(id)) throw new HttpError(403, 'interdit') }
    await pushPending(q, true, send)
    expect(q.settled).toEqual([2])
    expect(q.list[0]!.error).toContain('403')
    let retried = 0
    await pushPending(q, false, async () => { retried++ })
    expect(retried).toBe(0)
    await pushPending(q, true, async () => undefined)
    expect(q.list).toHaveLength(0)
  })
  it('ne prend pas une session terminée ou une panne du serveur pour un refus', async () => {
    for (const status of [401, 429, 500, 503]) {
      const q = queue(sale())
      await expect(pushPending(q, true, async () => { throw new HttpError(status, '') })).rejects.toBeInstanceOf(HttpError)
      expect(q.list[0]!.error).toBeUndefined()
    }
  })
  it('un journal refusé ne bloque pas la vente', async () => {
    const q = queue(sale())
    await pushPending(q, true, async (s) => { if (s.path === 'audit_log') throw new HttpError(400, '') })
    expect(q.settled).toEqual([1])
  })
  it('décrit ce qui attend', () => {
    const message = messageEntry(who, 'Bonjour')!
    expect(describePending([sale(), sale(), message])).toBe('2 ventes et 1 message')
    expect(describePending([message])).toBe('1 message')
    expect(messageEntry(who, '   ')).toBeNull()
  })
})

describe('historique et discussion', () => {
  const now = new Date(2026, 11, 31, 10)
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
  const sales = [{ id: 'aaa1', sale_date: at(30, 9), total_price: 100, payment_method: 'virement', seller_id: 'ali', client_id: 'c1' },
    { id: 'bbb2', sale_date: at(31, 9), total_price: 300, payment_method: 'espece', seller_id: 'moi', client_id: null }] as Sale[]
  it('trie, cherche et groupe par jour', () => {
    const all = visibleSales(sales, [{ sale_id: 'bbb2', refund_amount: 50 }] as SaleReturn[], null)
    expect(all.map((s) => [s.id, s.refunded])).toEqual([['bbb2', 50], ['aaa1', 0]])
    expect(byDay(all, (s) => s.sale_date, now).map((g) => g.label)).toEqual(["Aujourd'hui", 'Hier'])
    expect(dayLabel(at(2, 8), now)).toBe('Mercredi 2 décembre')
    const people = { ali: { username: 'Ali', lastname: 'Moussa' } }
    const find = (q: string) => searchSales(all, q, people, new Map([['c1', 'Zoé Said']])).map((s) => s.id)
    expect([find('#BBB'), find('moussa'), find('zoe'), find('especes'), find('rien')]).toEqual([['bbb2'], ['aaa1'], ['aaa1'], ['bbb2'], []])
    expect(visibleSales(sales, [], 'moi')).toHaveLength(1)
  })
  it('cherche un article sans accents, ou par son code exact', () => {
    const list = [product('1', 1, 0, 'Câble 2,5 mm'), product('2', 1, 3, 'Ampoule')]
    const names = (tab: 'all' | 'low' | 'out', q: string) => filterProducts(list, tab, null, q).map((p) => p.name)
    expect([names('all', 'cable 2,5'), names('all', 'qr-2'), names('low', ''), names('out', '')]).toEqual([['Câble 2,5 mm'], ['Ampoule'], ['Ampoule'], ['Câble 2,5 mm']])
  })
  it('garde en bas les messages à envoyer et cache ceux retirés', () => {
    const message = (id: string, sender: string, day: number, hour: number) => ({ id, sender_id: sender, body: id, created_at: at(day, hour) }) as ChatMessage
    const all = [message('attente', 'moi', 31, 7), message('un', 'ali', 31, 8), message('deux', 'ali', 31, 9)]
    const [day] = thread(all, 'moi', new Set(['attente']), now)
    expect(day!.items.map((m) => [m.id, m.showSender, m.pending])).toEqual([['un', true, false], ['deux', false, false], ['attente', false, true]])
    expect(withPending({ ...empty, chat_messages: all }, [retractEntry('un')]).chat_messages.map((m) => m.id)).toEqual(['attente', 'deux'])
  })
})
