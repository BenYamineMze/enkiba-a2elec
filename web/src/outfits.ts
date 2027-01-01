import type { Product } from './api'
import { isBottom, isTop } from './goods'
import { normalize } from './format'

/** Hauts et bas reconnus à leur nom, sinon à leur rayon ; null : pas de quoi composer une tenue. */
export function outfitParts(products: Product[]): [Product[], Product[]] | null {
  const tops: Product[] = [], bottoms: Product[] = []
  for (const p of products) {
    if (p.available === false) continue
    for (const text of [normalize(p.name), normalize(p.category)]) {
      const [top, bottom] = [isTop(text), isBottom(text)]
      if (top === bottom) continue // rien de reconnu, ou un ensemble complet
      ;(top ? tops : bottoms).push(p)
      break
    }
  }
  return tops.length && bottoms.length && tops.length + bottoms.length > 2 ? [tops, bottoms] : null
}
