import { describe, expect, it } from 'vitest'
import { countEntry, createEntry, editEntry, emptyForm, formOf, marginOf, openEntry, removeEntry, soldOf, stockEntry } from './articles'
import { HttpError } from './http'
import { inventoryReport, labelsReport, openSession, reviewOf } from './inventory'
import type { InventoryCount, Product, SaleItem, SaleReturn } from './model'
import { describePending, obsolete, withPending, type Entry, type ShopTables } from './outbox'
import { renderPaper } from './pdf'
import { qrBars } from './qr'
import { columnsOf, pullTable, pushPending } from './sync'

const who = { userId: 'moi', shopId: 'boutique' }
const p = (id: string, change: Partial<Product> = {}): Product =>
  ({ id, updated_at: 'x', name: id, category: 'Câbles', description: null, qr_code: `PROD-${id}`, price: 1000, quantity: 10, initial_stock: 10, low_stock_threshold: 5, ...change })
const tables: ShopTables = {
  products: [p('a'), p('b', { price: 500, quantity: 3 })], clients: [], sales: [], sale_items: [], sale_returns: [], chat_messages: [], quotes: [], quote_items: [],
  product_costs: [], sale_item_costs: [], inventory_sessions: [], inventory_counts: [],
}
const form = { ...emptyForm('Outils'), name: ' Pince ', price: '2 500', cost: '1500,5', quantity: '7' }
const paths = (e: Entry) => e.send.map((s) => `${s.method} ${s.path.split('?')[0]}`)
const json = (e: Entry) => JSON.parse(JSON.stringify(e.send)) as { path: string; body: Record<string, unknown> }[]

describe('article', () => {
  it("se crée avec un code QR ; son stock part en mouvement, jamais en quantité", () => {
    const { product, entry } = createEntry(who, form)
    expect(product).toMatchObject({ name: 'Pince', price: 2500, initial_stock: 7, low_stock_threshold: 5 })
    expect(product.qr_code).toMatch(/^PROD-[0-9A-F]{8}$/)
    expect(paths(entry)).toEqual(['POST products', 'POST product_costs', 'PATCH product_costs', 'POST stock_movements', 'POST audit_log'])
    const [row, , , move] = json(entry)
    expect(row!.body).not.toHaveProperty('quantity')
    expect(Object.keys(move!.body).sort()).toEqual(['created_by', 'delta', 'id', 'product_id', 'reason', 'shop_id'])
    expect(move!.body).toMatchObject({ delta: 7, reason: 'initial' })
    const seen = withPending(tables, [entry])
    expect(seen.products.find((x) => x.id === product.id)?.quantity).toBe(7)
    expect(seen.product_costs).toMatchObject([{ id: product.id, cost_price: 1500.5 }])
    expect(paths(createEntry(who, { ...form, quantity: '0', cost: '' }).entry)).toEqual(['POST products', 'POST audit_log'])
  })
  it('refuse une saisie incomplète', () => {
    const bad = (change: object) => () => createEntry(who, { ...form, ...change })
    expect(bad({ name: ' ' })).toThrow('nom')
    expect(bad({ category: '' })).toThrow('catégorie')
    expect(bad({ price: '12a' })).toThrow('Prix de vente')
    expect(bad({ cost: '-3' })).toThrow("Prix d'achat")
    expect(bad({ quantity: '' })).toThrow('Quantité')
    expect(() => editEntry(who, p('a'), 800, { ...formOf(p('a'), 800), cost: '' })).toThrow('effacé')
  })
  it("n'envoie que ce qui a changé, et jamais le prix d'achat dans le journal", () => {
    const same = formOf(p('a'), 800)
    expect(editEntry(who, p('a'), 800, same)).toBeNull()
    const price = editEntry(who, p('a'), 800, { ...same, price: '1200' })!
    expect(price.send[0]).toMatchObject({ path: 'products?id=eq.a', body: { price: 1200 }, must: true })
    expect(price.send[0]!.body).toEqual({ price: 1200 })
    expect(withPending(tables, [price]).products[0]).toMatchObject({ price: 1200, quantity: 10 })
    const cost = editEntry(who, p('a'), 800, { ...same, cost: '900' })!
    expect(paths(cost)).toEqual(['POST product_costs', 'PATCH product_costs'])
    expect(JSON.stringify(editEntry(who, p('a'), 800, { ...same, cost: '987', price: '1200' })!.send.at(-1))).not.toContain('987')
  })
  it('reçoit, corrige et supprime', () => {
    const more = stockEntry(who, p('a'), 5, 'restock'), less = stockEntry(who, p('a', { quantity: 15 }), -3, 'adjustment')
    expect(more.send[0]!.body).toMatchObject({ delta: 5, reason: 'restock' })
    expect(withPending(tables, [more, less]).products[0]).toMatchObject({ quantity: 12, initial_stock: 12 })
    expect(withPending(tables, [removeEntry(who, p('a'))]).products.map((x) => x.id)).toEqual(['b'])
    expect(describePending([more, less])).toBe('2 articles')
  })
  it('compte les ventes nettes et la marge', () => {
    const item = (sale_id: string, quantity: number) => ({ product_id: 'a', sale_id, quantity }) as SaleItem
    expect(soldOf('a', [item('v', 5), item('annulée', 9)], [item('v', 2) as unknown as SaleReturn], [{ id: 'v' }])).toBe(3)
    expect([marginOf(1000, 750), marginOf(0, 10)]).toEqual([{ amount: 250, rate: 0.25 }, { amount: -10, rate: null }])
  })
})

describe('inventaire', () => {
  const open = openEntry(who)
  const session = open.rows.inventory_sessions![0]!
  const count = (id: string, counted: number, expected: number) => ({ id: `c${id}`, session_id: session.id, product_id: id, counted, expected }) as InventoryCount

  it('la dernière saisie remplace la précédente', () => {
    const seen = withPending(tables, [open, countEntry(who, session.id, p('a'), 8), countEntry(who, session.id, p('a'), 9)])
    expect(openSession(seen.inventory_sessions)?.id).toBe(session.id)
    expect(seen.inventory_counts.map((c) => [c.counted, c.expected])).toEqual([[9, 10]])
    const [insert, patch] = json(countEntry(who, session.id, p('a'), 8))
    expect(insert!.path).toContain('on_conflict=session_id,product_id')
    // La base refuse `counted_at` à la création
    expect(insert!.body).not.toHaveProperty('counted_at')
    expect(patch!.body).toHaveProperty('counted_at')
  })
  it("chiffre les écarts au prix d'achat, sinon au prix de vente", () => {
    const r = reviewOf(session.id, [...tables.products, p('c')], [count('a', 8, 10), count('b', 4, 3), { ...count('c', 0, 9), session_id: 'autre' }], [{ id: 'a', updated_at: '', cost_price: 600 }])
    expect(r.gaps.map((l) => [l.product.id, l.diff, l.value, l.atCost])).toEqual([['a', -2, -1200, true], ['b', 1, 500, false]])
    expect([r.missing, r.surplus, r.uncounted.map((l) => l.product.id)]).toEqual([{ units: 2, value: 1200 }, { units: 1, value: 500 }, ['c']])
    const shop = { id: 'boutique', name: 'Quincaillerie', address: null, phone: null, email: null }
    const report = inventoryReport(r, shop, '2026-12-31T08:00:00Z')
    expect(report.blocks.map((b) => b.type)).toEqual(['table', 'totals', 'table'])
    expect(report.blocks[1]).toMatchObject({ amount: '−\u00a0700 KMF' })
    const pages = (r: Parameters<typeof renderPaper>[0]) => new TextDecoder('latin1').decode(renderPaper(r)).match(/\/Type \/Page\b(?!s)/g)?.length
    expect(pages(report)).toBe(1)
    expect(pages(labelsReport([...Array.from({ length: 13 }, (_, i) => p(`n${i}`)), p('sans', { qr_code: null })], shop))).toBe(2)
  })
  it('explique ce qui est abandonné', () => {
    expect(obsolete(open, 409, 'inventory_sessions_one_open')).toContain('déjà ouvert')
    expect(obsolete(open, 400, 'Inventaire clos ou introuvable')).toContain('clos')
    expect(obsolete(open, 403, 'autre')).toBeNull()
  })
})

it("un journal refusé n'empêche rien, un article refusé reste dans la file", async () => {
  const run = async (fail: string) => {
    const calls: string[] = []
    const log = (name: string) => async () => { calls.push(name) }
    await pushPending({ pending: async () => [createEntry(who, form).entry], settle: log('settle'), drop: log('drop'), markRejected: log('rejected') }, true,
      async (s) => { if (s.path.startsWith(fail)) throw new HttpError(403, 'refus') })
    return calls
  }
  expect([await run('audit_log'), await run('stock_movements')]).toEqual([['settle'], ['rejected']])
})

it("les prix d'achat se lisent par article", async () => {
  expect(columnsOf('product_costs')).toBe('id:product_id,updated_at,cost_price')
  const asked: Record<string, string>[] = []
  await pullTable({ getMeta: async () => undefined, applyPage: async () => undefined }, 'boutique', 'product_costs', async (_, params) => { asked.push(params); return [] })
  expect(asked[0]).toMatchObject({ order: 'updated_at.asc,product_id.asc' })
  expect(asked[0]!.or).toContain('product_id.gt.')
})

it('le code QR a ses trois repères et tient dans son carré', () => {
  const { size, bars } = qrBars('PROD-3F2A9C1B')
  expect(size).toBeGreaterThanOrEqual(21)
  expect(bars.every((b) => b.x + b.w <= size && b.y < size)).toBe(true)
  expect([bars[0], bars.find((b) => b.y === 0 && b.x === size - 7)?.w, bars.find((b) => b.y === size - 1 && b.x === 0)?.w]).toEqual([{ x: 0, y: 0, w: 7 }, 7, 7])
})
