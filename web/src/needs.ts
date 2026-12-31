import type { Product } from './api'
import { normalize } from './format'

// Besoins d'une installation (« un disjoncteur 10 A ») et articles du catalogue qui y répondent, trouvés
// par leur nom. Sert à la maison interactive et à « À prendre avec ».

/** `first` : article à proposer d'office, s'il est choisi par la boutique. */
export interface Need { name: string; options: { product: Product; label: string }[]; first?: string }

export const POT = [/^boite d.encastrement simple/, /^boite d.encastrement/, /^pot\b/]
/** Noms comparés sans accents ni majuscules. */
export const breaker = (amps: number) => new RegExp(`^disjoncteur (?!diff).*\\b${amps} ?a\\b`)

const collator = new Intl.Collator('fr', { numeric: true })

/** « Disjoncteur 10A ABB » et « Disjoncteur 10A Hager » : « Disjoncteur 10A », au choix ABB ou Hager. */
function toNeed(products: Product[]): Need {
  const names = products.map((p) => p.name.trim().split(/\s+/))
  let same = 0
  if (names.length > 1) while (names[0]![same] && names.every((w) => w[same] === names[0]![same])) same++
  return {
    name: same ? names[0]!.slice(0, same).join(' ') : products[0]!.name,
    options: products
      .map((product, i) => ({ product, label: names[i]!.slice(same).join(' ') || product.name }))
      .sort((a, b) => collator.compare(a.label, b.label)),
  }
}

/** Pour chaque besoin, les articles du premier motif qui trouve quelque chose. */
export function findNeeds(products: Product[], needs: RegExp[][]): Need[] {
  const named = products.map((product) => ({ product, name: normalize(product.name.trim()) }))
  return needs.flatMap((patterns) => {
    for (const pattern of patterns) {
      const found = named.filter((n) => pattern.test(n.name)).map((n) => n.product)
      // En rupture seulement s'il n'y a rien d'autre
      const ready = found.filter((p) => p.available !== false)
      if (found.length) return [toNeed(ready.length ? ready : found)]
    }
    return []
  })
}

/** Article proposé d'office : celui choisi par la boutique, sinon le moins cher. */
export const proposed = ({ options, first }: Need): Product =>
  options.find((o) => o.product.id === first)?.product ?? options.reduce((a, b) => (b.product.price < a.product.price ? b : a)).product
