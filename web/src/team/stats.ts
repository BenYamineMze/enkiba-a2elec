import type { People, Product } from './model'
import type { ShopTables } from './outbox'

// Statistiques et marges : mêmes calculs que Stats.kt dans l'app Android.

/** Mois civil ; `month` de 0 (janvier) à 11. */
export interface Month { year: number; month: number }
const dateOf = (m: Month) => new Date(m.year, m.month, 1)
export const monthName = (m: Month) => dateOf(m).toLocaleDateString('fr-FR', { month: 'long' })
export const monthShort = (m: Month) => { const s = dateOf(m).toLocaleDateString('fr-FR', { month: 'short' }); return s.charAt(0).toUpperCase() + s.slice(1) }
export const monthLabel = (m: Month) => { const s = `${monthName(m)} ${m.year}`; return s.charAt(0).toUpperCase() + s.slice(1) }
export const monthKey = (m: Month) => `${m.year}-${String(m.month + 1).padStart(2, '0')}`

/** Les `count` derniers mois, du plus ancien au mois en cours. */
export const lastMonths = (count: number, now = new Date()): Month[] => Array.from({ length: count }, (_, i) => {
  const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1)
  return { year: d.getFullYear(), month: d.getMonth() }
})

/** Période [start, end[ en millisecondes. */
export interface Range { start: number; end: number }
export const rangeOf = (m: Month): Range => ({ start: dateOf(m).getTime(), end: new Date(m.year, m.month + 1, 1).getTime() })
const inside = (iso: string, { start, end }: Range) => { const t = Date.parse(iso); return t >= start && t < end }

/** Remboursements et quantités rendues, réunis par clé. */
export function returned(rows: ShopTables['sale_returns'], key: 'sale_id' | 'sale_item_id') {
  const out = new Map<string, { amount: number; quantity: number }>()
  for (const r of rows) {
    const sum = out.get(r[key]) ?? { amount: 0, quantity: 0 }
    out.set(r[key], { amount: sum.amount + r.refund_amount, quantity: sum.quantity + r.quantity })
  }
  return out
}

/** Ventes de la période, dans l'ordre, avec le montant net des retours. */
export function salesIn(data: ShopTables, range: Range) {
  const back = returned(data.sale_returns, 'sale_id')
  return data.sales.filter((s) => inside(s.sale_date, range))
    .sort((a, b) => Date.parse(a.sale_date) - Date.parse(b.sale_date))
    .map((s) => { const refunded = back.get(s.id)?.amount ?? 0; return { ...s, refunded, net: s.total_price - refunded } })
}
type NetSale = ReturnType<typeof salesIn>[number]
export const sumOf = <T>(rows: T[], value: (r: T) => number) => rows.reduce((sum, r) => sum + value(r), 0)

export interface Day { day: number; label: string; total: number; count: number }
export function monthStats(sales: NetSale[], now = new Date()) {
  const midnight = (d: Date, back = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()
  const days = new Map<number, Day>()
  for (const s of sales) {
    const date = new Date(s.sale_date)
    const day = midnight(date)
    const week = date.toLocaleDateString('fr-FR', { weekday: 'short' })
    const label = day === midnight(now) ? 'Auj.' : day === midnight(now, 1) ? 'Hier' : `${week.charAt(0).toUpperCase()}${week.slice(1)} ${date.getDate()}`
    const sum = days.get(day) ?? { day, label, total: 0, count: 0 }
    days.set(day, { ...sum, total: sum.total + s.net, count: sum.count + 1 })
  }
  const net = sumOf(sales, (s) => s.net)
  const list = [...days.values()].sort((a, b) => b.day - a.day)
  const best = list.reduce<Day | null>((top, d) => (d.total > (top?.total ?? 0) ? d : top), null)
  const paid = (method: string) => sumOf(sales.filter((s) => s.payment_method === method), (s) => s.net)
  return { net, cash: paid('espece'), transfer: paid('virement'), count: sales.length, average: sales.length === 0 ? 0 : net / sales.length, days: list, best }
}

/** Lignes vendues dans la période, nettes des retours, avec le prix d'achat figé à la vente (null : inconnu). */
export function linesIn(data: ShopTables, range: Range) {
  const sales = new Map(salesIn(data, range).map((s) => [s.id, s]))
  const back = returned(data.sale_returns, 'sale_item_id')
  const costs = new Map(data.sale_item_costs.map((c) => [c.id, c.cost_price]))
  return data.sale_items.flatMap((i) => {
    const sale = sales.get(i.sale_id)
    if (!sale) return []
    const gone = back.get(i.id) ?? { amount: 0, quantity: 0 }
    return [{ ...i, sale_date: sale.sale_date, refunded: gone.amount, returned: gone.quantity, revenue: i.total_price - gone.amount, sold: i.quantity - gone.quantity, cost: costs.get(i.id) ?? null }]
  }).sort((a, b) => Date.parse(a.sale_date) - Date.parse(b.sale_date))
}
export type SoldLine = ReturnType<typeof linesIn>[number]
export const lineMargin = (l: SoldLine) => (l.cost === null ? 0 : l.revenue - l.cost * l.sold)

/** Marge par article. `covered` : chiffre des lignes qui ont un prix d'achat, base du taux. */
export function marginByProduct(lines: SoldLine[]) {
  const groups = new Map<string, SoldLine[]>()
  for (const l of lines) if (l.sold > 0) groups.set(l.product_id, [...(groups.get(l.product_id) ?? []), l])
  return [...groups].map(([id, list]) => {
    const known = list.filter((l) => l.cost !== null)
    return {
      id, name: list[0]!.product_name, sold: sumOf(list, (l) => l.sold), revenue: sumOf(list, (l) => l.revenue),
      covered: sumOf(known, (l) => l.revenue), coveredSold: sumOf(known, (l) => l.sold), margin: sumOf(known, lineMargin), known: known.length, unknown: list.length - known.length,
    }
  }).sort((a, b) => b.margin - a.margin)
}
/** Marge brute ; les lignes sans prix d'achat sont exclues, et comptées pour l'avertissement. */
export function marginStats(lines: SoldLine[]) {
  const products = marginByProduct(lines)
  const covered = sumOf(products, (p) => p.covered), margin = sumOf(products, (p) => p.margin)
  return {
    margin, rate: covered > 0 ? margin / covered : null, known: products.some((p) => p.known > 0),
    missing: sumOf(products, (p) => p.unknown), missingRevenue: sumOf(products, (p) => p.revenue - p.covered),
    top: products.filter((p) => p.known > 0).slice(0, 5),
  }
}

export function stockValue(products: Product[], costs: ShopTables['product_costs']) {
  const cost = new Map(costs.map((c) => [c.id, c.cost_price]))
  return {
    sale: sumOf(products, (p) => p.price * p.quantity),
    cost: sumOf(products, (p) => Math.max(0, p.quantity) * (cost.get(p.id) ?? 0)),
    missing: products.filter((p) => !cost.has(p.id)).length,
  }
}

/** Articles du plus entamé au moins entamé, par rapport au stock de référence. */
export const stockLines = (products: Product[]) => products.map((product) => {
  const total = product.initial_stock > 0 ? product.initial_stock : product.quantity
  return { product, total, percent: total > 0 ? Math.min(100, Math.max(0, Math.trunc((product.quantity * 100) / total))) : 0 }
}).sort((a, b) => a.percent - b.percent || a.product.name.localeCompare(b.product.name, 'fr'))

/** Ventes nettes par mois, du plus ancien au plus récent. */
export function byMonth(sales: NetSale[]) {
  const months = new Map<string, { label: string; count: number; net: number }>()
  for (const s of sales) {
    const d = new Date(s.sale_date), m = { year: d.getFullYear(), month: d.getMonth() }
    const sum = months.get(monthKey(m)) ?? { label: monthLabel(m), count: 0, net: 0 }
    months.set(monthKey(m), { ...sum, count: sum.count + 1, net: sum.net + s.net })
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([, m]) => m)
}

/** Nom complet pour les documents ; vide si la personne n'est plus dans l'équipe. */
export const personName = (people: People, id: string) => (people[id] ? `${people[id].username} ${people[id].lastname}`.trim() : '')
