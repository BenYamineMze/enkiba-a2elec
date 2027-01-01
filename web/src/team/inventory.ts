import { formatPrice } from '../format'
import type { InventoryCount, InventorySession, Product, ProductCost, ShopInfo } from './model'
import { moment, type Report } from './documents'

// Écarts d'un inventaire : mêmes calculs que Inventory.kt dans l'app Android.

export interface InventoryLine {
  product: Product
  count: InventoryCount | null
  /** Compté moins attendu ; 0 si l'article n'est pas compté. */
  diff: number
  /** Valeur de l'écart, au prix d'achat s'il est connu, sinon au prix de vente. */
  value: number
  atCost: boolean
}
export interface Review {
  counted: InventoryLine[]
  uncounted: InventoryLine[]
  gaps: InventoryLine[]
  missing: { units: number; value: number }
  surplus: { units: number; value: number }
}

export const openSession = (sessions: InventorySession[]) =>
  sessions.filter((s) => s.status === 'open').sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? null

export function reviewOf(sessionId: string, products: Product[], counts: InventoryCount[], costs: ProductCost[]): Review {
  const byProduct = new Map(counts.filter((c) => c.session_id === sessionId).map((c) => [c.product_id, c]))
  const costOf = new Map(costs.map((c) => [c.id, c.cost_price]))
  const lines = products.map((product): InventoryLine => {
    const count = byProduct.get(product.id) ?? null
    const cost = costOf.get(product.id)
    const diff = count ? count.counted - count.expected : 0
    return { product, count, diff, value: diff * (cost ?? product.price), atCost: cost !== undefined }
  }).sort((a, b) => a.product.name.localeCompare(b.product.name, 'fr'))
  const counted = lines.filter((l) => l.count)
  const sum = (rows: InventoryLine[]) => ({ units: rows.reduce((n, l) => n + Math.abs(l.diff), 0), value: rows.reduce((n, l) => n + Math.abs(l.value), 0) })
  return {
    counted, uncounted: lines.filter((l) => !l.count),
    gaps: counted.filter((l) => l.diff !== 0).sort((a, b) => a.value - b.value),
    missing: sum(counted.filter((l) => l.diff < 0)), surplus: sum(counted.filter((l) => l.diff > 0)),
  }
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const kmf = (n: number) => `${n < 0 ? '−\u00a0' : ''}${formatPrice(Math.abs(n))} KMF`
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Rapport remis à la validation : écarts, valeur, puis articles non comptés. */
export function inventoryReport(review: Review, shop: ShopInfo, openedAt: string, date = new Date()): Report {
  const { gaps, uncounted, missing, surplus } = review
  return {
    kind: 'report', title: 'Inventaire', file: 'Inventaire', date: date.toISOString(), shop,
    info: [`Ouvert le ${moment(openedAt)}`, `Validé le ${moment(date.toISOString())}`, `${plural(review.counted.length, 'article')} compté${review.counted.length > 1 ? 's' : ''}`],
    blocks: [
      ...(gaps.length > 0 ? [{
        type: 'table' as const, size: 8.5,
        columns: [{ title: 'Article', share: 40 }, { title: 'Attendu', share: 13, align: 'right' as const }, { title: 'Compté', share: 13, align: 'right' as const }, { title: 'Écart', share: 13, align: 'right' as const }, { title: 'Valeur', share: 21, align: 'right' as const }],
        rows: gaps.map((l) => [
          { text: l.product.name, note: l.product.category }, { text: String(l.count!.expected) }, { text: String(l.count!.counted) }, { text: signed(l.diff) },
          { text: `${l.value < 0 ? '−\u00a0' : ''}${formatPrice(Math.abs(l.value))}`, note: l.atCost ? "prix d'achat" : 'prix de vente' },
        ]),
      }] : []),
      {
        type: 'totals', label: 'Écart net', amount: kmf(surplus.value - missing.value),
        lines: [[`Manquants (${plural(missing.units, 'unité')})`, kmf(-missing.value)], [`Surplus (${plural(surplus.units, 'unité')})`, `+ ${kmf(surplus.value)}`]],
        notes: [
          ...(gaps.length === 0 ? ['Aucun écart : le stock compté correspond au stock attendu.'] : []),
          "Valeur au prix d'achat quand il est connu, sinon au prix de vente.",
          ...(uncounted.length > 0 ? [`${plural(uncounted.length, 'article')} non compté${uncounted.length > 1 ? 's' : ''} : stock inchangé (liste ci-dessous).`] : []),
        ],
      },
      ...(uncounted.length > 0 ? [{
        type: 'table' as const, size: 8,
        columns: [{ title: 'Non compté', share: 60 }, { title: 'Catégorie', share: 25 }, { title: 'Stock', share: 15, align: 'right' as const }],
        rows: uncounted.map((l) => [{ text: l.product.name }, { text: l.product.category }, { text: String(l.product.quantity) }]),
      }] : []),
    ],
  }
}

/** Planche d'étiquettes à découper, trois par ligne. */
export function labelsReport(products: Product[], shop: ShopInfo, date = new Date()): Report {
  const labels = products.filter((p) => p.qr_code?.trim()).map((p) => ({ name: p.name, price: `${formatPrice(p.price)} KMF`, code: p.qr_code!.trim() }))
  return {
    kind: 'report', title: 'Étiquettes', file: 'Etiquettes', date: date.toISOString(), shop,
    info: [plural(labels.length, 'article'), `Édité le ${moment(date.toISOString())}`], blocks: [{ type: 'labels', labels }],
  }
}
