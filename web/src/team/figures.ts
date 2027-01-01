import type { Product, Quote, Sale, SaleReturn } from './model'

/** Chiffres de l'accueil : mêmes calculs que HomeRepository dans l'app Android. */
export interface HomeData {
  net: number
  cash: number
  transfer: number
  yesterday: number
  salesCount: number
  lowStock: number
  openQuotes: number
  products: number
  stockValue: number
  recent: (Sale & { refunded: number })[]
}

/** « 2026-12-31 » dans le fuseau de l'appareil. */
export const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function computeHome(
  tables: { products: Product[]; sales: Sale[]; returns: SaleReturn[]; quotes: Quote[] },
  /** null : toute la boutique (admin) ; un vendeur ne voit que ses ventes et ses devis. */
  sellerId: string | null,
  now = new Date(),
): HomeData {
  const refunds = new Map<string, number>()
  for (const r of tables.returns) refunds.set(r.sale_id, (refunds.get(r.sale_id) ?? 0) + r.refund_amount)

  const today = localDay(now)
  const yesterday = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const data: HomeData = {
    net: 0, cash: 0, transfer: 0, yesterday: 0, salesCount: 0, lowStock: 0, openQuotes: 0,
    products: tables.products.length, stockValue: 0, recent: [],
  }
  const mine = tables.sales.filter((s) => sellerId === null || s.seller_id === sellerId)
  for (const s of mine) {
    const day = localDay(new Date(s.sale_date))
    const net = s.total_price - (refunds.get(s.id) ?? 0)
    if (day === yesterday) data.yesterday += net
    if (day !== today) continue
    data.net += net
    data.salesCount++
    if (s.payment_method === 'espece') data.cash += net
    if (s.payment_method === 'virement') data.transfer += net
  }
  for (const p of tables.products) {
    data.stockValue += p.price * p.quantity
    if (p.quantity <= p.low_stock_threshold) data.lowStock++
  }
  data.openQuotes = tables.quotes.filter((q) =>
    ['draft', 'accepted'].includes(q.status) && (!q.valid_until || q.valid_until >= today)
    && (sellerId === null || q.seller_id === sellerId)).length
  data.recent = mine
    .sort((a, b) => Date.parse(b.sale_date) - Date.parse(a.sale_date))
    .slice(0, 5).map((s) => ({ ...s, refunded: refunds.get(s.id) ?? 0 }))
  return data
}

/** Évolution en % par rapport à hier ; null sans vente hier. */
export const changeVsYesterday = (d: HomeData) =>
  d.yesterday <= 0 ? null : Math.round(((d.net - d.yesterday) / d.yesterday) * 100)

/** Part des espèces dans l'encaissé du jour, de 0 à 1. */
export const cashShare = (d: HomeData) => (d.net <= 0 ? 0 : Math.min(1, Math.max(0, d.cash / d.net)))

/** 1 240 000 → « 1,24 M », 84 500 → « 84,5 k ». */
export function formatCompact(n: number, full: (n: number) => string): string {
  const fr = (v: number, max: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: max })
  const a = Math.abs(n)
  if (a >= 1_000_000) return `${fr(n / 1_000_000, 2)}\u00a0M`
  if (a >= 10_000) return `${fr(n / 1000, 1)}\u00a0k`
  return full(n)
}

const PAYMENTS: Record<string, string> = {
  espece: 'Espèces', virement: 'Virement', mobile_money: 'Mobile money', cheque: 'Chèque', carte: 'Carte',
}
export const paymentLabel = (method: string) => PAYMENTS[method] ?? method

/** « 14:32 » aujourd'hui, « 15/10 · 14:32 » sinon. */
export function saleMoment(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return localDay(d) === localDay(now) ? time : `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${time}`
}

/** Référence courte d'une vente. */
export const shortRef = (id: string) => id.slice(0, 8).toUpperCase()
