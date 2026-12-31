import type { Product as SiteProduct } from '../api'
import { autoLines, isUseful, MAX_ITEMS, originOf, PLACES, readHouse, toProject, type Line, type SavedProject } from '../projects'
import { only, patchRow } from './account'
import { select } from './http'
import type { Product } from './model'
import { UserError } from './rules'

// Réglage de la maison interactive (« Ma maison »). Lu et enregistré en entier, sur le serveur.

interface Row { storefront_online: boolean; storefront_show_stock: boolean; house: unknown }
export interface HouseData { online: boolean; showStock: boolean; saved: SavedProject[] | null; hidden: string[] }

export async function loadHouse(shopId: string): Promise<HouseData> {
  const [shops, hidden] = await Promise.all([
    select<Row>('shops', { id: `eq.${shopId}`, select: 'storefront_online,storefront_show_stock,house' }),
    // Articles retirés du site : le client ne les verrait pas
    select<{ id: string }>('products', { shop_id: `eq.${shopId}`, storefront_visible: 'is.false', select: 'id' }),
  ])
  const row = only(shops)
  return { online: row.storefront_online, showStock: row.storefront_show_stock, saved: readHouse(row.house), hidden: hidden.map((p) => p.id) }
}

/** null : la maison d'origine. */
export async function saveHouse(shopId: string, house: SavedProject[] | null): Promise<SavedProject[] | null> {
  return readHouse((await patchRow<Pick<Row, 'house'>>('shops', { id: `eq.${shopId}`, select: 'house' }, { house })).house)
}

/** Le catalogue tel que le site le montre. */
export const siteProducts = (products: Product[], { hidden, showStock }: Pick<HouseData, 'hidden' | 'showStock'>): SiteProduct[] =>
  products.filter((p) => !hidden.includes(p.id)).map((p) => ({
    id: p.id, name: p.name, category: p.category, description: p.description ?? '', price: p.price, image: p.image ?? null, available: showStock ? p.quantity > 0 : null,
  }))

const line = (t: string | undefined) => t?.replace(/\s+/g, ' ').trim() ?? ''
const sameLines = (a: Line[], b: Line[]) => a.length === b.length && a.every((l, i) => !l.items && l.auto === b[i]!.auto)

/** Prêt à enregistrer : seulement ce qui change de l'original, pour suivre ses améliorations. */
export function cleanProject(draft: SavedProject, products: SiteProduct[]): SavedProject {
  const origin = originOf(draft.id)
  const title = line(draft.title) || origin?.title || ''
  if (!title) throw new UserError('Donnez un titre au projet')
  const chip = line(draft.chip) || origin?.chip || title.slice(0, 22).trim()
  const text = line(draft.text)
  const saved: SavedProject = { id: draft.id, on: draft.on }
  if (title !== origin?.title) saved.title = title
  if (chip !== origin?.chip) saved.chip = chip
  if (draft.text !== undefined && text !== (origin?.text ?? '')) saved.text = text
  if (!origin) { saved.place = draft.place ?? Object.keys(PLACES)[0]!; saved.icon = draft.icon ?? 'tool' }
  if (draft.lines && !sameLines(draft.lines, autoLines(draft.id))) saved.lines = draft.lines.map(cleanLine)
  const project = toProject(saved, products)
  if (saved.on && (!project || !isUseful(saved, project))) throw new UserError("Choisissez d'abord des articles, ou éteignez le projet")
  return saved
}

function cleanLine(l: Line): Line {
  if (!l.items) return { auto: l.auto! }
  if (l.items.length > MAX_ITEMS) throw new UserError(`${MAX_ITEMS} articles au plus par équipement`)
  const name = line(l.name)
  return { ...(l.auto && { auto: l.auto }), ...(name && { name }), items: l.items, ...(l.first && l.items.includes(l.first) && { first: l.first }) }
}
