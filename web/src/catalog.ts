import type { Product } from './api'
import { artFor, type Art, type Kind } from './art'
import { formatPrice, normalize } from './format'
import { cartons } from './packs'
import type { Trade } from './trades'

/** Tuiles de l'application (Color.kt) : fond et texte. */
const TINTS = [
  { bg: '#ddf5ea', ink: '#2b5e49' },
  { bg: '#e2eefb', ink: '#1f4e86' },
  { bg: '#fff4d6', ink: '#6e5100' },
  { bg: '#ece7fb', ink: '#4a3393' },
  { bg: '#fde9d9', ink: '#8a4417' },
  { bg: '#e8efec', ink: '#3e4d48' },
] as const
export type Tint = (typeof TINTS)[number]

/**
 * Couleur d'une carte d'après son dessin, pas son rayon : en pratique, une boutique range
 * presque tout dans une seule catégorie et la page serait d'une seule couleur.
 */
const KIND_TINT: Record<Kind, number> = {
  dj: 0, dd: 0, panel: 0,
  cable: 1, coil: 1, rj: 1,
  bulb: 2, spot: 2,
  switch: 3, socket: 3,
  pot: 4, jbox: 4, wago: 4,
  duct: 5, trunk: 5, tube: 5, box: 5,
  sack: 4, can: 4, soap: 2, jug: 2, pasta: 2, fish: 1, bottles: 1, carton: 5,
  dress: 4, skirt: 2, salouva: 0, boubou: 3, shirt: 1, tee: 4, pants: 1,
}
export const tintFor = (art: Art): Tint => TINTS[KIND_TINT[art.kind]]!

export interface Category {
  name: string
  count: number
  from: number
  tint: Tint
  art: Art
}

export const NO_CATEGORY = 'Autres articles'
export const categoryOf = (p: Product) => p.category.trim() || NO_CATEGORY

/** Rayons, du plus fourni au moins fourni, chacun avec sa couleur. */
export function categories(products: Product[], trade: Trade = 'electrical'): Category[] {
  const groups = new Map<string, Product[]>()
  for (const p of products) {
    const name = categoryOf(p)
    groups.set(name, [...(groups.get(name) ?? []), p])
  }
  return [...groups]
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b, 'fr'))
    .map(([name, list], i) => ({
      name,
      count: list.length,
      from: Math.min(...list.map((p) => p.price)),
      tint: TINTS[i % TINTS.length]!,
      art: categoryArt(name, list, trade),
    }))
}

/** Dessin d'un rayon : son nom s'il est parlant, sinon le dessin le plus fréquent de ses articles. */
function categoryArt(name: string, list: Product[], trade: Trade): Art {
  const byName = artFor(name, '', trade)
  if (byName.kind !== 'box') return byName
  const seen = new Map<string, { art: Art; n: number }>()
  for (const p of list) {
    const art = artFor(p.name, '', trade)
    if (art.kind === 'box') continue
    const entry = seen.get(art.kind) ?? { art, n: 0 }
    entry.n++
    seen.set(art.kind, entry)
  }
  return [...seen.values()].sort((a, b) => b.n - a.n)[0]?.art ?? byName
}

/**
 * Largeur de chaque tuile sur une grille de 4 colonnes, sans trou : la première est grande
 * (2 × 2), puis chaque rangée totalise 4.
 */
export function mosaic(n: number): (1 | 2 | 4 | 'big')[] {
  if (n <= 0) return []
  if (n === 1) return [4]
  if (n === 2) return [2, 2]
  if (n === 3) return ['big', 2, 2]
  const spans: (1 | 2 | 4 | 'big')[] = ['big', 2, 1, 1]
  for (let left = n - 4; left > 0; ) {
    const row = left === 5 ? 3 : Math.min(4, left)
    spans.push(...({ 1: [4], 2: [2, 2], 3: [2, 1, 1], 4: [1, 1, 1, 1] } as const)[row as 1 | 2 | 3 | 4])
    left -= row
  }
  return spans
}

export type Sort = '' | 'up' | 'down'

export function search(products: Product[], query: string, category: string, sort: Sort): Product[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const found = products.filter((p) => {
    if (category && categoryOf(p) !== category) return false
    const text = normalize(`${p.name} ${p.category} ${p.description}`)
    return words.every((w) => text.includes(w))
  })
  if (sort) return found.sort((a, b) => (sort === 'up' ? a.price - b.price : b.price - a.price))
  // « fil » : les fils d'abord, puis le reste du rayon « Câbles & Fils »
  const inName = (p: Product) => words.every((w) => normalize(p.name).includes(w))
  return [...found.filter(inName), ...found.filter((p) => !inName(p))]
}

// --- Ma liste : identifiant de l'article → quantité. Les cartons ont leur propre clé ---
export type List = Record<string, number>
export const packKey = (id: string) => `${id}:carton`
export const MAX_QUANTITY = 999

export function changeQuantity(list: List, id: string, delta: number): List {
  const next = Math.min(MAX_QUANTITY, (list[id] ?? 0) + delta)
  const { [id]: _, ...rest } = list
  return next > 0 ? { ...rest, [id]: next } : rest
}

/** Lignes encore au catalogue : un article retiré du site quitte la liste enregistrée. */
export function listLines(list: List, products: Product[]): Line[] {
  return products.flatMap((product) => {
    const { id, price, pack } = product
    const packs = pack ? list[packKey(id)] ?? 0 : 0, pieces = list[id] ?? 0
    return [
      ...(pack && packs > 0 ? [{ key: packKey(id), product, quantity: packs, price: pack.price, pack: pack.size }] : []),
      ...(pieces > 0 ? [{ key: id, product, quantity: pieces, price }] : []),
    ]
  })
}

/** `pack` : pièces par carton ; quantité et prix sont alors ceux du carton. */
export interface Line { key: string; product: Product; quantity: number; price: number; pack?: number }
export const total = (lines: Line[]) => lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

export const listMessage = (lines: Line[]) =>
  ['Bonjour, voici ma liste :', ...lines.map((l) => `- ${l.pack ? cartons(l.quantity, l.pack) : l.quantity} × ${l.product.name}`),
    `Total affiché sur le site : ${formatPrice(total(lines))} KMF`].join('\n')
