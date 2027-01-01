import { describe, expect, it } from 'vitest'
import { createEntry, editEntry, emptyForm, formOf } from './articles'
import { addLine, cartLine, cartTotal, quantityOf, refundOf, setPrice, setQuantity, type CartLine } from './cart'
import { invoicePaper } from './documents'
import type { Product, Sale, SaleItem, SaleReturn, ShopInfo } from './model'
import { quoteEntry, returnEntry, saleEntry } from './outbox'
import { stockLabel } from './stock'

const who = { userId: 'moi', shopId: 'boutique' }
const rice = { id: 'riz', name: 'Riz', category: 'Épicerie', price: 500, quantity: 30, low_stock_threshold: 5, pack_size: 12, pack_price: 5000 } as Product
const piece: CartLine = { productId: 'riz', name: 'Riz', listPrice: 500, unitPrice: 500, quantity: 3 }
const pack: CartLine = { ...piece, listPrice: 5000, unitPrice: 5000, quantity: 2, pack: 12 }
const added = (r: ReturnType<typeof addLine>) => { if ('error' in r) throw new Error(r.error); return r.lines }

describe('panier au carton', () => {
  it('garde cartons et pièces sur deux lignes, et compte le stock en pièces', () => {
    const cart = added(addLine([pack], piece, 30))
    expect(cart).toHaveLength(2)
    expect(quantityOf(cart, 'riz')).toBe(27)
    expect(cartTotal(cart)).toBe(11500)
    expect(addLine(cart, { ...pack, quantity: 1 }, 30)).toEqual({ error: 'Pas assez de stock pour un carton' })
    expect(addLine([], { ...pack, quantity: 3 }, 30)).toEqual({ error: 'Stock insuffisant : 2 cartons disponibles' })
  })
  it('plafonne les cartons au stock restant', () => {
    expect(setQuantity([pack, piece], pack, 9, 30)[0]!.quantity).toBe(2)
    expect(setQuantity([pack, { ...piece, quantity: 10 }], pack, 9, 30)[0]!.quantity).toBe(1)
  })
  it('ne confond pas un carton et une pièce au même prix', () => {
    expect(setPrice([pack, { ...piece, unitPrice: 4000 }], pack, 4000)).toHaveLength(2)
  })
})

describe('vente au carton', () => {
  const { entry } = saleEntry(who, [pack], [rice], 'espece', null)
  const item = entry.rows.sale_items![0]!, sale = entry.rows.sales![0]!
  it('enregistre des pièces et un total exact', () => {
    expect(item).toMatchObject({ quantity: 24, unit_price: 416.67, list_price: 416.67, total_price: 10000, pack_size: 12, pack_price: 5000 })
    expect(sale).toMatchObject({ total_price: 10000, has_negotiation: false })
    expect(entry.stock[0]!.delta).toBe(-24)
  })
  it('envoie les mêmes champs pour un carton et une pièce', () => {
    const body = saleEntry(who, [pack, piece], [rice], 'espece', null).entry.send.find((x) => x.path === 'sale_items')!.body as object[]
    expect(Object.keys(body[0]!)).toEqual(Object.keys(body[1]!))
    expect(body[1]).toMatchObject({ pack_size: null, pack_price: null })
  })
  it('signale un carton négocié', () => {
    expect(saleEntry(who, [{ ...pack, unitPrice: 4500 }], [rice], 'espece', null).entry.rows.sales![0]!.has_negotiation).toBe(true)
  })
  it('se relit comme elle a été vendue, même négociée', () => {
    expect(cartLine(item)).toEqual(pack)
    const deal = { ...pack, unitPrice: 4700 }
    const { entry: quote } = quoteEntry(who, [deal], [rice], { lastname: 'A', firstname: '', phone: '', address: '', email: '' })
    expect(cartLine(quote.rows.quote_items![0]!)).toEqual(deal)
  })
  it('rembourse exactement ce qui a été payé, même en plusieurs fois', () => {
    const back: SaleReturn[] = []
    const give = (n: number) => { back.push(returnEntry(who, item, n, 0, back).rows.sale_returns![0]!) }
    expect(refundOf(item, 12, [])).toBe(5000)
    for (const n of [1, 1, 1, 9, 12]) give(n)
    expect(back.reduce((sum, r) => sum + r.refund_amount, 0)).toBeCloseTo(10000, 2)
    expect(back[0]!.refund_amount).toBe(416.67)
  })
  it('écrit le carton sur la facture', () => {
    const paper = invoicePaper(sale as Sale, [item as SaleItem], [], { shop: {} as ShopInfo, client: null, seller: '' })
    expect(paper.lines).toEqual([{ name: 'Riz (carton de 12)', quantity: 2, unit: 5000, list: 5000, total: 10000, returned: 0, pack: 12 }])
  })
})

describe('fiche article', () => {
  const form = { ...emptyForm('Épicerie'), name: 'Riz', price: '500', quantity: '24' }
  it('demande une taille et un prix de carton', () => {
    expect(() => createEntry(who, { ...form, packed: true })).toThrow('pièces par carton')
    expect(() => createEntry(who, { ...form, packed: true, packSize: '1', packPrice: '5' })).toThrow('de 2 à')
    expect(() => createEntry(who, { ...form, packed: true, packSize: '12' })).toThrow('Prix du carton')
    expect(createEntry(who, { ...form, packed: true, packSize: '12', packPrice: '5 000', feast: '0,5' }).product).toMatchObject({ pack_size: 12, pack_price: 5000, feast_per_100: 0.5 })
    expect(createEntry(who, form).product).not.toHaveProperty('pack_size')
  })
  it("n'envoie que ce qui change, et retire le carton en entier", () => {
    expect(editEntry(who, rice, null, formOf(rice, null))).toBeNull()
    expect(editEntry(who, rice, null, { ...formOf(rice, null), packPrice: '4800' })!.fix!.change).toEqual({ pack_price: 4800 })
    expect(editEntry(who, rice, null, { ...formOf(rice, null), packed: false })!.fix!.change).toEqual({ pack_size: null, pack_price: null })
  })
  it('dit le stock en cartons', () => {
    expect(stockLabel(rice)).toBe('Stock : 30 (2 cartons de 12 et 6 pièces)')
    expect(stockLabel({ ...rice, quantity: 7 })).toBe('Stock : 7')
  })
})
