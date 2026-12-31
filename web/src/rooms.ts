import type { Product } from './api'
import { normalize } from './format'

// Maison interactive : pour chaque pièce, les articles à prendre, cherchés par leur nom dans le
// catalogue de la boutique. Rien à saisir ; ce qui n'est pas vendu n'apparaît pas.

export type RoomId = 'salon' | 'chambre' | 'bureau' | 'cuisine' | 'entree'
interface Plan { id: RoomId; chip: string; title: string; text: string; needs: RegExp[][] }
export interface Need { name: string; options: { product: Product; label: string }[] }
export interface Room extends Omit<Plan, 'needs'> { needs: Need[] }

export const POT = [/^boite d.encastrement simple/, /^boite d.encastrement/, /^pot\b/]
export const breaker = (amps: number) => new RegExp(`^disjoncteur (?!diff).*\\b${amps} ?a\\b`)

/**
 * Noms sans accents ni majuscules. Pour chaque besoin, le premier motif qui trouve quelque chose l'emporte.
 * Fils et disjoncteurs suivent les repères de Legrand : 1,5 mm² jusqu'à 16 A, 2,5 mm² à 20 A, 6 mm² à 32 A.
 */
const PLANS: Plan[] = [
  { id: 'salon', chip: 'Une lampe', title: 'Installer une lampe', text: 'Un point lumineux et son interrupteur.',
    needs: [[/^fil .*\b1[.,]5\b/], [breaker(10)], [/^interrupteur simple encastr/, /^interrupteur (?!diff)/], POT, [/^ampoule/]] },
  { id: 'chambre', chip: 'Une prise', title: 'Ajouter une prise', text: 'Pour une lampe de chevet, un téléphone, un ventilateur.',
    needs: [[/^fil .*\b2[.,]5\b/], [breaker(20)], [/^prise simple encastr/, /^prise (?!.*(rj|tv))/], POT, [/wago 3\b/, /wago/]] },
  { id: 'bureau', chip: 'Internet', title: 'Amener Internet au bureau', text: 'Une prise réseau au mur, plus stable que le Wi-Fi.',
    needs: [[/^prise .*rj ?45/], POT, [/^gaine .*\b16\b/]] },
  { id: 'cuisine', chip: 'Une plaque de cuisson', title: 'Brancher une plaque de cuisson', text: 'Un circuit à part, avec un câble plus gros.',
    needs: [[/^(cable|fil) (.*[ g])?6( ?mm|$)/], [breaker(32)], [/^gaine .*\b20\b/], [/^boite de derivation 80/, /^boite de derivation/]] },
  { id: 'entree', chip: 'Le tableau', title: 'Monter un tableau électrique', text: 'Le cœur de la maison : il protège chaque circuit.',
    needs: [[/^coffret/, /^tableau/], [/^(interrupteur )?differentiel .*\b40 ?a\b/, /^(interrupteur )?differentiel/], [/^disjoncteur (?!diff)/], [/^peigne/]] },
]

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

/** Pièces utiles pour ce catalogue ; vide : la boutique ne vend pas de quoi équiper une maison. */
export function rooms(products: Product[]): Room[] {
  const useful = PLANS.map(({ needs, ...plan }) => ({ ...plan, needs: findNeeds(products, needs) })).filter((room) => room.needs.length > 1)
  return useful.length > 1 ? useful : []
}

/** Modèle proposé d'office : le moins cher. */
export const cheapest = (need: Need): Product => need.options.reduce((a, b) => (b.product.price < a.product.price ? b : a)).product
