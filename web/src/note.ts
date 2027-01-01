import type { Product } from './api'
import type { Line } from './catalog'

export interface Note { title: string; rows: { name: string; quantity: number | null }[]; end: string }

const ROWS = 4
const LONG = 19
const shorten = (name: string) => (name.length > LONG ? `${name.slice(0, LONG - 1).trimEnd()}…` : name)

/** Ce que l'électricien a sur son bloc-notes : la liste du client, ou un exemple tant qu'elle est vide. */
export function noteFor(lines: Pick<Line, 'product' | 'quantity' | 'pack'>[], products: Product[]): Note {
  if (lines.length) {
    const kept = lines.length > ROWS ? ROWS - 1 : ROWS
    const rows: Note['rows'] = lines.slice(0, kept).map((l) => ({ name: shorten(l.pack ? `Carton ${l.product.name}` : l.product.name), quantity: l.quantity }))
    if (lines.length > ROWS) rows.push({ name: `et ${lines.length - kept} autres articles`, quantity: null })
    return { title: 'Ma liste', rows, end: 'Prête à envoyer' }
  }
  // Un article par rayon, au nom assez court pour tenir sur une ligne
  const seen = new Set<string>()
  const some = products.filter((p) => p.available !== false && p.name.length <= LONG && !seen.has(p.category) && seen.add(p.category))
  return { title: 'Par exemple', rows: some.slice(0, ROWS).map((p, i) => ({ name: p.name, quantity: [2, 1, 1, 4][i]! })), end: 'Envoyée au magasin' }
}
