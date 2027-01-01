import { normalize } from '../format'
import { inCartons } from '../packs'
import type { Product } from './model'

// Règles de la liste des produits : mêmes que ProductFilters.kt dans l'app Android.

export type StockTab = 'all' | 'low' | 'out'
export const levelOf = (p: Product): 'ok' | 'low' | 'out' => (p.quantity <= 0 ? 'out' : p.quantity <= p.low_stock_threshold ? 'low' : 'ok')

/** Recherche sans accents : nom, catégorie ou code QR exact ; tri alphabétique. */
export function filterProducts(products: Product[], tab: StockTab, category: string | null, query: string): Product[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const code = query.trim().toLowerCase()
  return products
    .filter((p) => (tab === 'all' || levelOf(p) === tab) && (category === null || p.category.trim() === category))
    .filter((p) => {
      const text = normalize(`${p.name} ${p.category}`)
      return words.every((w) => text.includes(w)) || (code !== '' && p.qr_code?.toLowerCase() === code)
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Article portant ce code QR, à l'identique comme dans l'app Android. */
export const findByQr = (products: Product[], code: string) => products.find((p) => p.qr_code?.trim() === code.trim() && code.trim() !== '')

export const categoriesOf = (products: Product[]) =>
  [...new Set(products.map((p) => p.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'))

export const stockLabel = (p: Product) =>
  ({ out: 'Rupture de stock', low: `Stock faible : ${p.quantity}`, ok: `Stock : ${p.quantity}` })[levelOf(p)]
  + (p.pack_size && p.quantity >= p.pack_size ? ` (${inCartons(p.quantity, p.pack_size)})` : '')
