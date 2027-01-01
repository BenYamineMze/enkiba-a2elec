import { supabase } from './config'
import type { Place } from './format'
import type { Pack } from './packs'

export interface Shop {
  name: string
  slug: string
  /** Voir readTrade. */
  trade?: string
  title: string
  address: string
  phone: string
  hours: string
  /** Position du magasin ; null : pas renseignée. */
  location?: Place | null
  /** Messages en cours, dans l'ordre choisi. */
  announcements?: string[]
  /** Maison interactive réglée par la boutique (voir readHouse) ; null : celle d'origine. */
  house?: unknown
  /** Pages de la boutique, seulement celles renseignées. */
  socials?: Partial<Record<'tiktok' | 'facebook' | 'instagram', string>>
}

export interface Product {
  id: string
  name: string
  category: string
  description: string
  price: number
  /** Fichier de la photo ; null : dessin. */
  image?: string | null
  /** null : la boutique n'affiche pas la disponibilité. */
  available: boolean | null
  /** Vendu aussi au carton ; absent d'une base plus ancienne. */
  pack?: Pack | null
  /** Pièces à prévoir pour 100 invités ; null : pas proposé. */
  feast?: number | null
}

export interface Storefront {
  shop: Shop
  products: Product[]
}

/** Les deux seules fonctions que la base ouvre aux visiteurs (migration storefront). */
async function rpc<T>(name: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${supabase.url}/rest/v1/rpc/${name}?${new URLSearchParams(params)}`, {
    headers: { apikey: supabase.key },
    signal: signal ?? null,
  })
  if (!res.ok) throw new Error(`${name} : HTTP ${res.status}`)
  return res.json() as Promise<T>
}

/** null : boutique inconnue, suspendue ou pas en ligne (la base ne dit pas laquelle des trois). */
export const fetchStorefront = (slug: string, signal?: AbortSignal) =>
  rpc<Storefront | null>('storefront', { p_slug: slug }, signal)

export const fetchShops = (signal?: AbortSignal) =>
  rpc<Pick<Shop, 'name' | 'slug'>[]>('storefront_shops', {}, signal)
