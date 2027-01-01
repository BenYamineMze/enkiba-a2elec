import type { Product } from './api'
import { categoryOf, type Sort } from './catalog'
import { normalize } from './format'

// Articles proches réunis sous une seule carte, d'après leur nom : « Borne Wago 2 entrées »
// et « Borne Wago 5 entrées » donnent la famille « Borne Wago ». Rien à saisir.

/** Tailles écrites en toutes lettres, avec leur rang pour le tri. */
const WORDS: Record<string, string> = { simple: '1', double: '2', triple: '3', quadruple: '4' }
const isSize = (word: string) => /^(n°)?\d/i.test(word) || normalize(word) in WORDS

/** Nom coupé à la première taille ; `model` vide : pas de taille, donc pas de famille. */
export function splitName(name: string): { family: string; model: string } {
  const words = name.trim().split(/\s+/)
  const at = words.findIndex(isSize)
  return at > 0 ? { family: words.slice(0, at).join(' '), model: words.slice(at).join(' ') } : { family: words.join(' '), model: '' }
}

export interface Model { product: Product; label: string; size: string; rest: string }
export interface Family { key: string; name: string; from: number; cover: Product; models: Model[] }
export type Entry = { product: Product; family?: undefined } | { family: Family; product?: undefined }

const collator = new Intl.Collator('fr', { numeric: true })
const rank = (label: string) => label.split(' ').map((w) => WORDS[normalize(w)] ?? w).join(' ')

/** « 10A ABB » → 10A + ABB ; « 1,5 mm² bleu » → 1,5 mm² + bleu. */
function toModel(product: Product): Model {
  const label = splitName(product.name).model
  const [, size, rest] = /^((?:n°)?\d\S*(?: (?:mm²|mm|cm|m|A|V|W|kW)(?= |$))?)(?: (.+))?$/i.exec(label) ?? []
  return { product, label, size: size ?? '', rest: rest ?? '' }
}

const keyOf = (p: Product) => {
  const { family, model } = splitName(p.name)
  return model ? `${normalize(categoryOf(p))}|${normalize(family)}` : ''
}

/** Familles d'au moins deux modèles, dans un même rayon. */
export function families(products: Product[]): Map<string, Family> {
  const groups = new Map<string, Product[]>()
  for (const p of products) {
    const key = keyOf(p)
    if (key) groups.set(key, [...(groups.get(key) ?? []), p])
  }
  return new Map([...groups].filter(([, list]) => list.length > 1).map(([key, list]) => {
    const models = list.map(toModel).sort((a, b) => collator.compare(rank(a.label), rank(b.label)))
    const sorted = models.map((m) => m.product)
    return [key, {
      key, models,
      name: splitName(sorted[0]!.name).family,
      from: Math.min(...sorted.map((p) => p.price)),
      cover: sorted.find((p) => p.image && p.available !== false) ?? sorted.find((p) => p.image) ?? sorted[0]!,
    }]
  }))
}

/**
 * Cartes à afficher. Une famille trouvée en entier donne une seule carte ; une recherche qui n'en
 * garde qu'une partie (« wago 5 ») montre directement les articles.
 */
export function entries(found: Product[], all: Map<string, Family>, sort: Sort): Entry[] {
  const seen = new Map<string, number>()
  for (const p of found) seen.set(keyOf(p), (seen.get(keyOf(p)) ?? 0) + 1)
  const done = new Set<string>()
  const list: Entry[] = []
  for (const product of found) {
    const family = all.get(keyOf(product))
    if (!family || seen.get(family.key) !== family.models.length) list.push({ product })
    else if (!done.has(family.key)) { done.add(family.key); list.push({ family }) }
  }
  // Le prix affiché sur une famille est son plus bas : c'est lui qui la classe
  const price = (e: Entry) => e.family ? e.family.from : e.product.price
  return sort ? list.sort((a, b) => (sort === 'up' ? price(a) - price(b) : price(b) - price(a))) : list
}

/** Tailles à proposer en filtre : seulement pour une longue famille où chaque taille a plusieurs modèles possibles. */
export function sizes({ models }: Family): string[] {
  const all = [...new Set(models.map((m) => m.size))]
  return models.length > 8 && all.length > 1 && models.every((m) => m.size && m.rest) ? all : []
}
