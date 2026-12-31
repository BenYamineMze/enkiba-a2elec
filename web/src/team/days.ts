import { normalize } from '../format'
import { localDay, paymentLabel } from './figures'
import type { ChatMessage, People, Sale, SaleItem, SaleReturn } from './model'

/** « Aujourd'hui », « Hier », sinon « Lundi 2 novembre ». */
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const day = localDay(date)
  if (day === localDay(now)) return "Aujourd'hui"
  if (day === localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Hier'
  const sameYear = date.getFullYear() === now.getFullYear()
  const text = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export const nameOf = (people: People, id: string) => {
  const p = people[id]
  return (p && `${p.username} ${p.lastname}`.trim()) || "Membre de l'équipe"
}

export type NetSale = Sale & { refunded: number }

/** Ventes visibles, la plus récente en premier ; un vendeur ne voit que les siennes. */
export function visibleSales(sales: Sale[], returns: SaleReturn[], sellerId: string | null): NetSale[] {
  const refunds = new Map<string, number>()
  for (const r of returns) refunds.set(r.sale_id, (refunds.get(r.sale_id) ?? 0) + r.refund_amount)
  return sales
    .filter((s) => sellerId === null || s.seller_id === sellerId)
    .map((s) => ({ ...s, refunded: refunds.get(s.id) ?? 0 }))
    .sort((a, b) => Date.parse(b.sale_date) - Date.parse(a.sale_date))
}

/** Recherche : début de la référence, vendeur, client ou mode de paiement. */
export function searchSales(sales: NetSale[], query: string, people: People, clients: Map<string, string>): NetSale[] {
  const q = normalize(query.trim().replace(/^#/, ''))
  if (!q) return sales
  return sales.filter((s) => s.id.startsWith(q)
    || [nameOf(people, s.seller_id), s.client_id && clients.get(s.client_id), paymentLabel(s.payment_method)].some((t) => t && normalize(t).includes(q)))
}

export function byDay<T>(items: T[], dateOf: (t: T) => string, now = new Date()): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = []
  for (const item of items) {
    const label = dayLabel(dateOf(item), now)
    const last = groups.at(-1)
    if (last?.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}

/** Quantité déjà rendue sur une ligne de vente. */
export const returnedOf = (item: SaleItem, returns: SaleReturn[]) =>
  returns.reduce((sum, r) => (r.sale_item_id === item.id ? sum + r.quantity : sum), 0)

export type Bubble = ChatMessage & { mine: boolean; pending: boolean; showSender: boolean }

/** Fil de discussion par jour ; le nom n'est montré qu'au début d'une suite de messages. */
export function thread(messages: ChatMessage[], userId: string, waiting: Set<string>, now = new Date()) {
  const sorted = [...messages].sort((a, b) =>
    // Ce qui attend d'être envoyé reste en bas, même si l'horloge de l'appareil retarde
    Number(waiting.has(a.id)) - Number(waiting.has(b.id)) || Date.parse(a.created_at) - Date.parse(b.created_at))
  return byDay(sorted, (m) => m.created_at, now).map(({ label, items }) => ({
    label,
    items: items.map((m, i): Bubble => ({
      ...m, mine: m.sender_id === userId, pending: waiting.has(m.id),
      showSender: m.sender_id !== userId && items[i - 1]?.sender_id !== m.sender_id,
    })),
  }))
}
