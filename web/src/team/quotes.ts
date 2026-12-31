import { normalize } from '../format'
import { localDay, shortRef } from './figures'
import type { Client, Product, Quote, QuoteItem } from './model'

// Règles des devis : les mêmes que Quote.java et HistoryFilters.kt dans l'app Android.

/** Validité d'un nouveau devis, en jours. */
const VALIDITY_DAYS = 30

export const quoteRef = (id: string) => `DEV-${shortRef(id)}`
export const clientName = (c: Client | null | undefined) => (c ? `${c.firstname ?? ''} ${c.lastname ?? ''}`.trim() : '')
export const defaultValidity = (from: Date) => localDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() + VALIDITY_DAYS))

/** Un devis converti ou refusé n'expire plus. */
export const isExpired = (q: Quote, now = new Date()) =>
  q.valid_until !== null && q.status !== 'converted' && q.status !== 'rejected' && q.valid_until < localDay(now)
export const isConvertible = (q: Quote) => q.status !== 'converted' && q.status !== 'rejected'

export type QuoteState = 'draft' | 'accepted' | 'converted' | 'expired' | 'rejected'
export const QUOTE_STATES: Record<QuoteState, { label: string; tone: string }> = {
  draft: { label: 'Brouillon', tone: 'lav' },
  accepted: { label: 'Accepté', tone: 'sky' },
  converted: { label: 'Converti', tone: 'mint' },
  expired: { label: 'Expiré', tone: 'peach' },
  rejected: { label: 'Refusé', tone: 'danger' },
}
export function stateOf(q: Quote, now = new Date()): QuoteState {
  if (isExpired(q, now)) return 'expired'
  return q.status === 'accepted' || q.status === 'converted' || q.status === 'rejected' ? q.status : 'draft'
}

/** Devis visibles, le plus récent en premier ; un vendeur ne voit que les siens. */
export const visibleQuotes = (quotes: Quote[], sellerId: string | null) =>
  quotes.filter((q) => sellerId === null || q.seller_id === sellerId).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

/** Recherche : début de la référence (« DEV-3F2A » ou « 3F2A ») ou client ; `state` : null pour tous. */
export function searchQuotes(quotes: Quote[], state: QuoteState | null, query: string, clients: Map<string, string>): Quote[] {
  const q = normalize(query.trim()).replace(/^#?(dev-)?/, '')
  return quotes.filter((x) => (state === null || stateOf(x) === state)
    && (!q || x.id.startsWith(q) || normalize((x.client_id && clients.get(x.client_id)) || '').includes(q)))
}

/** « 2026-10-31 » → « 31/10/2026 ». */
export const shortDate = (day: string) => day.slice(0, 10).split('-').reverse().join('/')

/** À dire avant de convertir : devis expiré, article supprimé, stock insuffisant. */
export function conversionWarnings(quote: Quote, items: QuoteItem[], products: Product[]): string[] {
  const out = isExpired(quote) ? [`Ce devis a expiré le ${shortDate(quote.valid_until!)}.`] : []
  // Un article peut occuper deux lignes, à deux prix : le stock se compare au total
  const asked = new Map<string, { name: string; quantity: number }>()
  for (const i of items) asked.set(i.product_id, { name: i.product_name, quantity: (asked.get(i.product_id)?.quantity ?? 0) + i.quantity })
  for (const [id, { name, quantity }] of asked) {
    const product = products.find((p) => p.id === id)
    if (!product) out.push(`${name} n'existe plus dans le catalogue.`)
    else if (product.quantity < quantity) out.push(`${name} : ${product.quantity} en stock pour ${quantity} demandé${quantity > 1 ? 's' : ''}.`)
  }
  return out
}
