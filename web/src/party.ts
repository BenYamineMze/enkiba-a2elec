import type { Product } from './api'
import { bestBuy } from './packs'

// « Préparer une fête » : quantités réglées par la boutique, article par article (feast_per_100).

export const GUESTS = { min: 20, max: 500, step: 10, start: 100 }
export interface Serving { product: Product; packs: number; pieces: number; total: number }

/** Articles proposés ; vide s'il y en a trop peu pour parler d'une fête. */
export function feastProducts(products: Product[]): Product[] {
  const found = products.filter((p) => p.feast && p.feast > 0 && p.available !== false)
  return found.length > 1 ? found : []
}

/** Toujours arrondi à la pièce du dessus : mieux vaut un peu trop que pas assez. */
export const feastFor = (products: Product[], guests: number): Serving[] =>
  products.map((product) => ({ product, ...bestBuy(Math.ceil(Number(((product.feast! * guests) / 100).toFixed(4))), product.price, product.pack) }))
