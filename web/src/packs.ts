// Vente au carton, commune au site et à l'app de l'équipe. Les stocks sont toujours comptés en pièces.

export interface Pack { size: number; price: number }

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`
/** « 2 cartons de 12 » */
export const cartons = (n: number, size: number) => `${plural(n, 'carton')} de ${size}`

/** Pièces dites en cartons : « 2 cartons de 12 et 3 pièces ». */
export function inCartons(pieces: number, size: number): string {
  const full = Math.floor(pieces / size), rest = pieces % size
  return [...(full > 0 ? [cartons(full, size)] : []), ...(rest > 0 || full === 0 ? [plural(rest, 'pièce')] : [])].join(' et ')
}

/** Façon la moins chère d'avoir au moins `pieces` : des cartons, et des pièces si c'est plus avantageux. */
export function bestBuy(pieces: number, price: number, pack: Pack | null | undefined): { packs: number; pieces: number; total: number } {
  if (!pack) return { packs: 0, pieces, total: pieces * price }
  const full = Math.floor(pieces / pack.size), rest = pieces % pack.size
  const way = (packs: number, alone: number) => ({ packs, pieces: alone, total: packs * pack.price + alone * price })
  const ways = [way(0, pieces), way(full, rest), way(full + (rest > 0 ? 1 : 0), 0)]
  // À prix égal, le carton entier : plus simple à préparer
  return ways.reduce((a, b) => (b.total <= a.total ? b : a))
}
