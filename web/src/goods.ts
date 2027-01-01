// Dessins des articles d'alimentation et de vêtements, faute de photos. Comme dans art.ts : du SVG
// construit ici, jamais à partir d'un texte saisi. Dégradés et motifs : voir Gradients.

/** Une forme, puis sa lumière par-dessus. */
const F = (d: string, c: string, light = 'lit') => `<path d="${d}" fill="${c}"/><path d="${d}" fill="url(#${light})"/>`
const R = (x: number, y: number, w: number, h: number, c: string, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const text = (x: number, y: number, s: number, t: string) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="inherit" font-size="${s}" font-weight="800" fill="#fff">${t}</text>`
const floor = '<ellipse cx="62" cy="108" rx="44" ry="5" fill="#000" opacity=".13"/>'
const fold = (d: string) => `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="1.600" stroke-linecap="round"/>`
export type Pattern = '' | 'flowers' | 'stripes'
const print = (d: string, p: Pattern) => (p ? `<path d="${d}" fill="url(#${p})"/>` : '')

/** Épicerie, sur une grille de 120 × 120. */
const FOOD = {
  sack: (c: string, t: string) => floor + F('M26 26Q60 15 94 26Q90 60 99 102Q60 114 21 102Q30 60 26 26Z', '#f5efe0') + `<path d="M26 26Q60 15 94 26L93 35Q60 25 27 35Z" fill="${c}"/><path d="M30 24l4 8M42 21l2 8M54 20l1 7M66 20v7M78 21l-2 8M90 24l-4 8" stroke="#fff" stroke-width="1.500" opacity=".7"/>` + F('M29 50Q60 44 91 50L94 84Q60 91 26 84Z', c) + text(60, 74, t.length > 5 ? 14 : 17, t),
  can: (c: string, milk: boolean) => floor + F('M33 26H87V98Q60 110 33 98Z', '#c8ced2') + F('M33 34H87V92Q60 103 33 92Z', c) + '<ellipse cx="60" cy="26" rx="27" ry="8" fill="#e9edef"/><ellipse cx="60" cy="26" rx="22" ry="5.500" fill="#b7bfc4"/><circle cx="60" cy="62" r="17" fill="#fff" opacity=".94"/>'
    + (milk ? '<path d="M60 50q11 14 0 22q-11-8 0-22z" fill="#2f6db5"/>' : '<circle cx="60" cy="64" r="11" fill="#d7263d"/><path d="M60 55l-7-3h5l2-5 2 5h5z" fill="#2c8a45"/><path d="M52 62a8 8 0 0 1 5-6" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>'),
  jug: () => floor + F('M44 20h16v9q24 5 28 22v46q0 8-8 8H42q-8 0-8-8V44q0-11 10-15z', '#f2c230') + '<path d="M72 44q9 4 9 13v14q-8 0-9-7z" fill="#fff6d6"/>' + R(42, 12, 20, 10, '#d7263d', 3) + R(38, 62, 30, 30, '#fff', 4) + '<path d="M53 67q9 10 0 20q-9-10 0-20z" fill="#e0a800"/>',
  fish: () => floor + F('M14 56Q14 42 30 42H90Q106 42 106 56V80Q106 94 90 94H30Q14 94 14 80Z', '#a9b4bb') + F('M19 54Q19 46 31 46H89Q101 46 101 54V70Q101 78 89 78H31Q19 78 19 70Z', '#1f6fa8') + '<path d="M34 62q14-11 34 0l11-7v14l-11-7q-20 11-34 0z" fill="#eaf4fa"/><circle cx="42" cy="61" r="1.800" fill="#14342b"/><circle cx="92" cy="50" r="4" fill="none" stroke="#e8edf0" stroke-width="2"/>',
  pasta: () => floor + F('M36 18H84L88 102Q60 108 32 102Z', '#1d4fa0') + '<path d="M42 50h36v36H42z" fill="#f7d873"/><path d="M46 50v36M51 50v36M56 50v36M61 50v36M66 50v36M71 50v36M75 50v36" stroke="#d9a52c" stroke-width="1.500"/>' + text(60, 41, 13, 'PÂTES'),
  bottles: (c: string) => floor + [26, 48, 70].map((x) => F(`M${x + 7} 24h10v8q7 5 7 12v56q0 5-5 5h-14q-5 0-5-5V44q0-7 7-12z`, c) + R(x + 6, 17, 12, 8, '#1669b3', 2) + R(x, 58, 24, 17, '#1669b3')).join('') + '<path d="M22 66h78v36H22z" fill="#fff" opacity=".28"/>',
  soap: () => floor + F('M16 62L74 48L104 60V84L46 100L16 86Z', '#eab93e', 'down') + '<path d="M16 62L74 48l30 12-58 16z" fill="#f8dc86"/><path d="M46 76v24" stroke="#c7952b" stroke-width="1.500"/><path d="M44 63l30-7" stroke="#c7952b" stroke-width="3"/>',
  carton: () => floor + '<path d="M14 42L60 28l46 14-46 15z" fill="#e0b27e"/>' + F('M14 42L60 57v51L14 92z', '#c89058', 'down') + '<path d="M106 42L60 57v51l46-16z" fill="#a06f3e"/><path d="M33 36l46 15v13l-8 3V53L25 39z" fill="#f2ddba"/>',
}

/** Vêtements, sur une grille de 120 × 156. */
const WEAR = {
  tee: (c: string, p: Pattern) => { const d = 'M42 20Q60 36 78 20L103 33L95 59L84 54Q83 92 86 130Q60 136 34 130Q37 92 36 54L25 59L17 33Z'; return F(d, c) + print(d, p) + '<path d="M42 20Q60 36 78 20Q60 43 42 20Z" fill="#000" opacity=".22"/>' + fold('M38 62q4 30 1 60M82 66q-5 28-2 54M36 54q3-8 2-14M84 54q-3-8-2-14') },
  shirt: (c: string, p: Pattern) => { const d = 'M44 18L60 30L76 18L98 30Q108 60 108 104L95 107Q92 76 85 60Q84 98 86 132Q60 137 34 132Q36 98 35 60Q28 76 25 107L12 104Q12 60 22 30Z'; return F(d, c) + print(d, p) + '<path d="M44 18L60 31L52 42L38 24Z" fill="#fff" opacity=".4"/><path d="M76 18L60 31L68 42L82 24Z" fill="#fff" opacity=".22"/>' + fold('M60 32V134M40 70q3 28 0 54M80 72q-4 26-1 52') + [48, 66, 84, 102, 120].map((y) => `<circle cx="63" cy="${y}" r="1.700" fill="#fff" stroke="#0005" stroke-width=".5"/>`).join('') },
  dress: (c: string, p: Pattern) => { const d = 'M45 12L50 27Q60 37 70 27L75 12L82 15Q85 38 78 56Q83 100 102 142Q60 155 18 142Q37 100 42 56Q35 38 38 15Z'; return F(d, c) + print(d, p) + '<path d="M42 55Q60 61 78 55L79 62Q60 68 41 62Z" fill="#000" opacity=".28"/>' + fold('M52 68q-4 40-16 76M60 68v80M68 68q4 40 16 76M46 66q-5 34-20 74M74 66q5 34 20 74') },
  boubou: (c: string, p: Pattern) => { const d = 'M44 16Q60 27 76 16L108 36L104 84L88 82Q89 112 92 142Q60 148 28 142Q31 112 32 82L16 84L12 36Z'; return F(d, c) + print(d, p) + '<path d="M50 20Q60 27 70 20L66 64Q60 70 54 64Z" fill="none" stroke="#f3cf72" stroke-width="2.500"/><path d="M60 27v34M55 36h10M55 44h10M56 52h8" stroke="#f3cf72" stroke-width="1.600"/><path d="M16 79l16-2M88 77l16 2" stroke="#f3cf72" stroke-width="3"/>' + fold('M40 84q3 28-1 56M50 76q2 34-1 66M80 84q-3 28 1 56M70 76q-2 34 1 66') },
  salouva: (c: string, p: Pattern) => { const d = 'M37 40Q60 31 83 40Q86 92 92 142Q60 149 28 142Q34 92 37 40Z'; return F(d, c) + print(d, p || 'flowers') + '<path d="M29 130Q60 137 91 130L92 142Q60 149 28 142Z" fill="#ffc62e"/><path d="M30 126Q60 133 90 126" stroke="#fff" stroke-width="2" fill="none"/>' + F('M34 42Q28 18 48 14Q76 14 88 34L97 88L84 92Q80 54 62 40Q48 32 41 48Z', c) + '<path d="M95 77l2 11-13 4-2-11z" fill="#ffc62e"/>' + fold('M52 50q-2 40-8 76M66 48q0 44 0 82M76 60q3 36 6 66') },
  pants: (c: string, p: Pattern) => { const d = 'M36 12H84Q88 72 90 142L67 144Q66 92 60 52Q54 92 53 144L30 142Q32 72 36 12Z'; return F(d, c) + print(d, p) + '<path d="M36 12H84L85 22H35Z" fill="#000" opacity=".2"/>' + fold('M60 22v30M45 30q-3 50-4 108M75 30q3 50 4 108M38 24q6 10 0 16M82 24q-6 10 0 16') },
  skirt: (c: string, p: Pattern) => { const d = 'M40 14H80Q86 72 102 136Q60 150 18 136Q34 72 40 14Z'; return F(d, c) + print(d, p) + '<path d="M40 14H80L81 24H39Z" fill="#000" opacity=".22"/>' + fold('M47 26q-5 60-16 112M56 26q-2 60-6 118M64 26q2 60 6 118M73 26q5 60 16 112') },
}

/** Dessins bruts, pour composer une scène (étal, vitrine). */
export const raw = { ...FOOD, ...WEAR }

type Draws = Record<string, (...args: never[]) => string>
const fit = <T extends Draws>(draws: T, transform: string) =>
  Object.fromEntries(Object.entries(draws).map(([kind, draw]) => [kind, (...args: never[]) => `<g transform="${transform}">${draw(...args)}</g>`])) as T

/** Les mêmes, ramenés à la grille de 200 × 200 des articles. */
export const goods = { ...fit(FOOD, 'translate(4 0) scale(1.6)'), ...fit(WEAR, 'translate(28 6) scale(1.2)') }

const COLORS: [RegExp, string][] = [
  [/\brouges?\b|bordeaux/, '#c9293f'], [/marine|nuit/, '#27407f'], [/\bbleue?s?\b/, '#2f6db5'], [/\bverte?s?\b/, '#1f8a5f'],
  [/jaunes?|moutarde|ocre/, '#dc9a2c'], [/orange|corail/, '#f0714e'], [/violet|mauve/, '#7c4bb0'], [/\broses?\b/, '#e58aa8'],
  [/\bnoire?s?\b/, '#2b2a30'], [/\bblanc(he)?s?\b|ecrue?/, '#f2f1ee'], [/\bgrise?s?\b/, '#8d9299'], [/marron|brune?/, '#7a4f35'], [/beige|sable/, '#cdb48c'],
]
const colorOf = (t: string, other: string) => COLORS.find(([words]) => words.test(t))?.[1] ?? other
const patternOf = (t: string): Pattern => (/fleur|imprime/.test(t) ? 'flowers' : /\brayee?s?\b|rayures?/.test(t) ? 'stripes' : '')

export const isTop = (t: string) => /chemis(e|ette|ier)s?\b(?! de nuit)|\bt-? ?shirts?\b|\btee\b|\bpolos?\b|debardeur|\bpulls?\b|sweat|\bvestes?\b|blouse|tunique|\bhauts?\b|\btops?\b/.test(t)
export const isBottom = (t: string) => /\bjupes?\b|pantalon|\bjeans?\b|\bshorts?\b|legging|jogging/.test(t)

type Found<K> = { [N in keyof K]: K[N] extends (...args: infer A) => string ? [N, ...A] : never }[keyof K]

/** Dessin d'après un texte sans accents ni majuscules ; du plus précis au plus large. */
export function foodArt(t: string): Found<typeof FOOD> | null {
  if (/savon|lessive|detergent|javel/.test(t)) return ['soap']
  if (/sardine|\bthon\b|maquereau/.test(t)) return ['fish']
  if (/tomate|conserve/.test(t)) return ['can', '#c4232f', false]
  if (/huile/.test(t)) return ['jug']
  if (/\blaits?\b/.test(t)) return ['can', '#2f6db5', true]
  if (/\bpates?\b|spaghetti|macaroni|vermicelle|nouille/.test(t)) return ['pasta']
  if (/\briz\b/.test(t)) return ['sack', '#c4232f', 'RIZ']
  if (/\bsucres?\b/.test(t)) return ['sack', '#2a7f9e', 'SUCRE']
  if (/\bfarines?\b/.test(t)) return ['sack', '#b5651d', 'FARINE']
  if (/\bsel\b/.test(t)) return ['sack', '#2f6db5', 'SEL']
  if (/\b(jus|sodas?|limonade|sirops?)\b/.test(t)) return ['bottles', '#f2a33c']
  if (/\beaux?\b|boisson/.test(t)) return ['bottles', '#a9dcf4']
  return null
}

export function wearArt(t: string): Found<typeof WEAR> | null {
  const p = patternOf(t)
  if (/salouva|saluva|chiromani|\bpagnes?\b/.test(t)) return ['salouva', colorOf(t, '#1c8a8f'), p]
  if (/boubou|kandzu|kanzu|djellaba|gandoura|abaya|qamis/.test(t)) return ['boubou', colorOf(t, '#7c4bb0'), p]
  if (/\brobes?\b/.test(t)) return ['dress', colorOf(t, '#c9293f'), p]
  if (/\bjupes?\b/.test(t)) return ['skirt', colorOf(t, '#dc9a2c'), p]
  if (isBottom(t)) return ['pants', colorOf(t, '#2c4a7c'), p]
  if (/chemis|\bvestes?\b|blouse/.test(t)) return ['shirt', colorOf(t, '#e9eef1'), p]
  if (isTop(t)) return ['tee', colorOf(t, '#f0714e'), p]
  return null
}
