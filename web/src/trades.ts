/** Métiers connus de la base (contrainte shops_trade) ; `example` : aide à la saisie du site vitrine. */
export const TRADES = {
  general: { label: 'Commerce général', title: 'Tout pour la maison', news: "Nouvel arrivage cette semaine" },
  electrical: { label: 'Électricité', title: "Tout pour l'électricité", news: 'Arrivage de câbles 2,5 mm²' },
  food: { label: 'Alimentation en gros', title: 'Remplissez la réserve', news: 'Arrivage de riz 25 kg' },
  clothing: { label: 'Vêtements', title: 'La nouvelle collection est là', news: 'Nouvelles robes en magasin' },
} as const

export type Trade = keyof typeof TRADES
export const TRADE_LIST = Object.keys(TRADES) as Trade[]

/** Absent : base ou session d'avant les métiers, donc une boutique d'électricité. Inconnu : version neutre. */
export function readTrade(value: unknown): Trade {
  if (value === undefined || value === null) return 'electrical'
  return typeof value === 'string' && Object.hasOwn(TRADES, value) ? (value as Trade) : 'general'
}
