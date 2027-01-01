import { formatPrice } from '../format'
import { cartLine } from './cart'
import { localDay, paymentLabel, shortRef } from './figures'
import type { Client, Quote, QuoteItem, Sale, SaleItem, SaleReturn, ShopInfo } from './model'
import { quoteRef, shortDate } from './quotes'

// Contenu d'une facture ou d'un devis, sans la mise en page (pdf.ts). Mêmes textes que l'app Android.

/** Au carton : quantité et prix sont ceux du carton, `returned` reste en pièces. */
export interface PaperLine { pack?: number; name: string; quantity: number; unit: number; list: number; total: number; returned: number }
export interface Paper {
  kind: 'invoice' | 'quote'
  ref: string
  date: string
  shop: ShopInfo
  client: Client | null
  seller: string
  lines: PaperLine[]
  total: number
  refunded: number
  payment?: string
  validUntil: string | null
  notes: string | null
}

/** Rapport interne (inventaire, étiquettes…), fait de blocs mis bout à bout. */
export interface Cell { text: string; note?: string; noteColor?: string; strike?: string }
export interface Column { title: string; share: number; align?: 'left' | 'center' | 'right' }
export type Block =
  | { type: 'table'; columns: Column[]; rows: Cell[][]; size: number }
  | { type: 'totals'; lines: [string, string][]; label: string; amount: string; euros?: number; notes: string[] }
  | { type: 'labels'; labels: { name: string; price: string; code: string }[] }
export interface Report { kind: 'report'; title: string; file: string; date: string; shop: ShopInfo; info: string[]; blocks: Block[] }
/** Fichier tout prêt (classeur, clôture) ; `load` le crée ou le télécharge. */
export interface Ready { kind: 'file'; title: string; info: string; file: string; message: string; load: () => Promise<Blob> }

/** « 31 décembre 2026, 14:32 » */
export function moment(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

type Around = Pick<Paper, 'shop' | 'client' | 'seller'>

const linesOf = (items: (SaleItem | QuoteItem)[], returns: SaleReturn[]): PaperLine[] => items.map((i) => {
  const l = cartLine(i)
  return {
    name: l.pack ? `${l.name} (carton de ${l.pack})` : l.name, quantity: l.quantity, unit: l.unitPrice, list: l.listPrice, total: i.total_price,
    returned: returns.reduce((sum, r) => (r.sale_item_id === i.id ? sum + r.quantity : sum), 0), ...(l.pack && { pack: l.pack }),
  }
})

export const invoicePaper = (sale: Sale, items: SaleItem[], returns: SaleReturn[], around: Around): Paper => ({
  ...around, kind: 'invoice', ref: shortRef(sale.id), date: sale.sale_date, lines: linesOf(items, returns), total: sale.total_price,
  refunded: returns.reduce((sum, r) => (r.sale_id === sale.id ? sum + r.refund_amount : sum), 0),
  payment: paymentLabel(sale.payment_method), validUntil: null, notes: null,
})

export const quotePaper = (quote: Quote, items: QuoteItem[], around: Around): Paper => ({
  ...around, kind: 'quote', ref: quoteRef(quote.id), date: quote.created_at, lines: linesOf(items, []), total: quote.total_price,
  refunded: 0, validUntil: quote.valid_until, notes: quote.notes,
})

export const paperTitle = (p: Paper | Report | Ready) => (p.kind === 'report' || p.kind === 'file' ? p.title : `${p.kind === 'invoice' ? 'Facture' : 'Devis'} ${p.ref}`)
export const fileName = (p: Paper | Report) => `${p.kind === 'report' ? p.file : `${p.kind === 'invoice' ? 'Facture' : 'Devis'}_${p.ref}`}_${localDay(new Date(p.date))}.pdf`

/** Message qui accompagne le PDF. */
export function paperMessage(p: Paper): string {
  const first = p.client?.firstname?.trim()
  const hello = first ? `Bonjour ${first}, ` : 'Bonjour, '
  const amount = `d'un montant de ${formatPrice(p.total - p.refunded)} KMF.`
  return p.kind === 'invoice'
    ? `${hello}voici votre facture n° ${p.ref} de ${p.shop.name}, ${amount} Merci pour votre achat !`
    : `${hello}voici votre devis ${p.ref} de ${p.shop.name}, ${amount}${p.validUntil ? ` Il est valable jusqu'au ${shortDate(p.validUntil)}.` : ''}`
}

/** Découpe un texte en lignes de `width` au plus ; un mot trop long est coupé, la dernière ligne permise finit par « … ». */
export function wrap(text: string, width: number, measure: (s: string) => number, max = Infinity): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of text.trim().split(/\s+/)) {
    const next = current ? `${current} ${word}` : word
    if (measure(next) <= width) { current = next; continue }
    if (current) lines.push(current)
    let rest = [...word]
    while (rest.length > 1 && measure(rest.join('')) > width) {
      let cut = rest.length - 1
      while (cut > 1 && measure(rest.slice(0, cut).join('')) > width) cut--
      lines.push(rest.slice(0, cut).join(''))
      rest = rest.slice(cut)
    }
    current = rest.join('')
  }
  if (current || lines.length === 0) lines.push(current)
  if (lines.length <= max) return lines
  let last = [...lines[max - 1]!]
  while (last.length > 0 && measure(`${last.join('')}…`) > width) last = last.slice(0, -1)
  return [...lines.slice(0, max - 1), `${last.join('').trimEnd()}…`]
}
