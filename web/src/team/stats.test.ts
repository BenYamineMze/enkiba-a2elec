import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { accountingFile, accountingSheets, closingDays, closingReport, endOf, filePart, lastDay } from './accounting'
import type { Product, Sale, SaleItem, SaleReturn, ShopInfo } from './model'
import type { ShopTables } from './outbox'
import { lastMonths, linesIn, marginStats, monthKey, monthStats, rangeOf, salesIn, stockLines, stockValue } from './stats'
import { columnName, serial, workbook } from './xlsx'

// Dates écrites à l'heure de l'appareil : les mois et les jours sont ceux que voit la boutique
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString()
const now = new Date(2026, 11, 31, 18)
const sale = (id: string, sale_date: string, total_price: number, payment_method = 'espece') =>
  ({ id, sale_date, total_price, payment_method, seller_id: 'moi', client_id: null, has_negotiation: false }) as Sale
const item = (id: string, sale_id: string, product_id: string, quantity: number, total_price: number) =>
  ({ id, sale_id, product_id, product_name: product_id, quantity, list_price: total_price / quantity, unit_price: total_price / quantity, total_price }) as SaleItem
const product = (id: string, price: number, quantity: number, initial_stock = 0) => ({ id, name: id, category: 'Câbles', price, quantity, initial_stock, low_stock_threshold: 5 }) as Product
const data: ShopTables = {
  products: [product('a', 1000, 10, 40), product('b', 500, -2), product('c', 200, 4)],
  clients: [], chat_messages: [], quotes: [], quote_items: [], inventory_sessions: [], inventory_counts: [],
  product_costs: [{ id: 'a', updated_at: '', cost_price: 600 }, { id: 'b', updated_at: '', cost_price: 300 }],
  sale_item_costs: [{ id: 'l1', updated_at: '', cost_price: 600 }, { id: 'l3', updated_at: '', cost_price: 700 }],
  sales: [sale('v1', at(2026, 12, 31, 9), 4000), sale('v2', at(2026, 12, 30), 1000, 'virement'), sale('v3', at(2026, 12, 1, 0), 3000), sale('v4', at(2026, 11, 30, 23), 9000)],
  sale_items: [item('l1', 'v1', 'a', 4, 4000), item('l2', 'v2', 'b', 2, 1000), item('l3', 'v3', 'a', 3, 3000), item('l4', 'v4', 'a', 9, 9000)],
  sale_returns: [{ id: 'r1', sale_id: 'v1', sale_item_id: 'l1', product_id: 'a', quantity: 1, refund_amount: 1000, created_by: 'moi', created_at: at(2026, 12, 31, 10) } as SaleReturn],
}
const december = rangeOf({ year: 2026, month: 11 })

describe('statistiques', () => {
  it('les mois passent d\'une année à l\'autre, même un 31', () => {
    expect(lastMonths(5, new Date(2027, 0, 31)).map(monthKey)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01'])
  })
  it('compte le mois net des retours, par mode de paiement et par jour', () => {
    const s = monthStats(salesIn(data, december), now)
    expect(s).toMatchObject({ net: 7000, cash: 6000, transfer: 1000, count: 3 })
    expect(s.days.map((d) => [d.label, d.total])).toEqual([['Auj.', 3000], ['Hier', 1000], ['Mar. 1', 3000]])
    expect(monthStats([], now)).toMatchObject({ net: 0, average: 0, best: null, days: [] })
  })
  it('la marge ignore les lignes sans prix d\'achat et ce qui a été rendu', () => {
    const m = marginStats(linesIn(data, december))
    // 3 000 − 3 × 600, puis 3 000 − 3 × 700
    expect(m).toMatchObject({ margin: 2100, rate: 0.35, missing: 1, missingRevenue: 1000, known: true })
    expect(m.top).toMatchObject([{ id: 'a', coveredSold: 6, margin: 2100 }])
  })
  it('valeur et état du stock', () => {
    expect(stockValue(data.products, data.product_costs)).toEqual({ sale: 9800, cost: 6000, missing: 1 })
    expect(stockLines(data.products).map((l) => [l.product.id, l.percent])).toEqual([['b', 0], ['a', 25], ['c', 100]])
  })
})

describe('classeur', () => {
  it('colonnes et dates comme Excel', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA'])
    expect(serial(new Date(2026, 0, 1, 12))).toBeCloseTo(46023.5, 6)
  })
  it('échappe le texte et garde les montants en nombres', () => {
    const files = unzipSync(workbook([{ name: 'A & B', columns: [['T', 10], ['N', 10]], rows: [['<Câble> "2\u0001"', { n: 1250.5, as: 'money' }], [null, { n: NaN, as: 'int' }]] }]))
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!)
    expect(sheet).toContain('&lt;Câble&gt; &quot;2 &quot;')
    expect(sheet).toContain('<c r="B2" s="3"><v>1250.5</v></c>')
    expect(sheet).not.toContain('NaN')
    expect(strFromU8(files['xl/workbook.xml']!)).toContain('name="A &amp; B"')
  })
  it('six feuilles, seulement la période demandée', () => {
    const args = [data, { moi: { username: 'Awa', lastname: 'Said' } }, 'Essai', 'décembre 2026', december, now] as unknown as Parameters<typeof accountingSheets>
    const sheets = accountingSheets(...args)
    expect(sheets.map((s) => [s.name, s.rows.length])).toEqual([['Synthèse', 12], ['Ventes', 3], ['Lignes', 3], ['Retours', 1], ['Stock', 3], ['Marge', 2]])
    expect(sheets[0]!.rows).toContainEqual(["Chiffre d'affaires net (KMF)", { n: 7000, as: 'money' }])
    expect(sheets[1]!.rows[0]![2]).toBe('Awa Said')
    expect(Object.keys(unzipSync(accountingFile(...args)))).toHaveLength(11)
  })
  it('nom de fichier sans accent', () => { expect(filePart(' Épicerie Volo-Volo ! ')).toBe('Epicerie-Volo-Volo') })
})

describe('clôture', () => {
  it('le jour choisi est inclus, la fin exclue', () => {
    expect(endOf('2026-12-31').getTime()).toBe(new Date(2027, 0, 1).getTime())
    expect(lastDay(endOf('2026-11-30').toISOString())).toBe('2026-11-30')
    expect(closingDays(now)).toEqual({ yesterday: '2026-12-30', month: '2026-11-30', year: '2025-12-31' })
  })
  it('récapitulatif par mois', () => {
    const report = closingReport(data, { id: 's', name: 'Essai' } as ShopInfo, '2026-12-30', now)
    const [table, totals] = report.blocks
    expect(table).toMatchObject({ rows: [[{ text: 'Novembre 2026' }, { text: '1' }, {}], [{ text: 'Décembre 2026' }, { text: '2' }, {}]] })
    expect(totals).toMatchObject({ type: 'totals', euros: 13000 })
  })
})
