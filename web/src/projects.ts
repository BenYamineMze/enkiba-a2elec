import type { Product } from './api'
import { breaker, findNeeds, POT, type Need } from './needs'

// Projets de la maison interactive. Le site en propose d'origine, avec des articles trouvés par leur
// nom ; l'administrateur peut les régler ou en créer (colonne shops.house, page « Ma maison »).

export type Piece = 'salon' | 'chambre' | 'bureau' | 'cuisine' | 'entree' | 'dehors' | 'combles'
/** `at` : point à toucher, dans le repère du dessin (760 × 540). */
export interface Place { name: string; piece: Piece; at: [number, number] }

/** Équipement : liste automatique (`auto`), ou articles choisis dans `items`. */
export interface Line { auto?: string; name?: string; items?: string[]; first?: string }
/** Projet enregistré ; ce qui manque garde sa valeur d'origine. */
export interface SavedProject { id: string; on: boolean; title?: string; chip?: string; text?: string; place?: string; icon?: string; lines?: Line[] }
export interface Project { id: string; own: boolean; icon: string; place: Place; chip: string; title: string; text: string; needs: Need[] }

interface Origin { icon: string; place: Place; chip: string; title: string; text: string; off?: true; /** Un seul article suffit. */ few?: true; needs: Record<string, RegExp[]> }

export const MAX_SHOWN = 10
export const MAX_LINES = 10
export const MAX_ITEMS = 40

const LIGHT = [/^fil .*\b1[.,]5\b/], POWER = [/^fil .*\b2[.,]5\b/], WAGO = [/wago 3\b/, /wago/]
const JUNCTION = [/^boite de derivation 80/, /^boite de derivation/], SWITCH = [/^interrupteur simple encastr/, /^interrupteur (?!diff)/]

/** Fils et disjoncteurs suivent les repères de Legrand : 1,5 mm² jusqu'à 16 A, 2,5 mm² à 20 A, 6 mm² à 32 A. */
export const ORIGINS: Record<string, Origin> = {
  lampe: { icon: 'bulb', place: { name: 'Salon', piece: 'salon', at: [187, 390] }, chip: 'Une lampe', title: 'Installer une lampe', text: 'Un point lumineux et son interrupteur.',
    needs: { fil: LIGHT, disjoncteur: [breaker(10)], interrupteur: SWITCH, boite: POT, ampoule: [/^ampoule/] } },
  lumiere: { icon: 'spots', place: { name: 'Plafond du salon', piece: 'salon', at: [272, 352] }, chip: 'Plus de lumière', title: 'Mettre plus de lumière', text: 'Des spots au plafond, pour éclairer toute la pièce.',
    needs: { spot: [/^spot led/, /^spot/], panneau: [/^panneau led/], interrupteur: SWITCH, fil: LIGHT, borne: WAGO } },
  prise: { icon: 'plug', place: { name: 'Chambre', piece: 'chambre', at: [333, 283] }, chip: 'Une prise', title: 'Ajouter une prise', text: 'Pour une lampe de chevet, un téléphone, un ventilateur.',
    needs: { fil: POWER, disjoncteur: [breaker(20)], prise: [/^prise simple encastr/, /^prise (?!.*(rj|tv))/], boite: POT, borne: WAGO } },
  moulure: { icon: 'trunk', place: { name: 'Mur de la chambre', piece: 'chambre', at: [230, 214] }, chip: 'Sans casser le mur', title: 'Passer les fils sans casser le mur', text: 'Les fils courent dans une moulure, posée sur le mur.',
    needs: { moulure: [/^moulure 32/], interieur: [/^angle interieur 32/], plat: [/^angle plat 32/], embout: [/^embout.* 32/], prise: [/^prise simple en saillie/] } },
  gaine: { icon: 'coil', place: { name: 'Sous le toit', piece: 'combles', at: [380, 114] }, chip: 'Dans le mur', title: 'Passer les fils dans le mur', text: 'La gaine protège les fils cachés dans le mur.',
    needs: { gaine16: [/^gaine .*\b16\b/], gaine20: [/^gaine .*\b20\b/], boite: POT, derivation: JUNCTION, borne: WAGO } },
  internet: { icon: 'wifi', place: { name: 'Bureau', piece: 'bureau', at: [419, 295] }, chip: 'Internet', title: 'Amener Internet au bureau', text: 'Une prise réseau au mur, plus stable que le Wi-Fi.',
    needs: { prise: [/^prise .*rj ?45/], boite: POT, gaine: [/^gaine .*\b16\b/] } },
  plaque: { icon: 'pan', place: { name: 'Cuisine', piece: 'cuisine', at: [420, 413] }, chip: 'Une plaque de cuisson', title: 'Brancher une plaque de cuisson', text: 'Un circuit à part, avec un câble plus gros.',
    needs: { cable: [/^(cable|fil) (.*[ g])?6( ?mm|$)/], disjoncteur: [breaker(32)], gaine: [/^gaine .*\b20\b/], derivation: JUNCTION } },
  tableau: { icon: 'panel', place: { name: 'Entrée', piece: 'entree', at: [588, 402] }, chip: 'Le tableau', title: 'Monter un tableau électrique', text: 'Le cœur de la maison : il protège chaque circuit.',
    needs: { coffret: [/^coffret/, /^tableau/], differentiel: [/^(interrupteur )?differentiel .*\b40 ?a\b/, /^(interrupteur )?differentiel/], disjoncteur: [/^disjoncteur (?!diff)/], peigne: [/^peigne/] } },
  allumer: { icon: 'push', place: { name: "Porte d'entrée", piece: 'entree', at: [654, 362] }, chip: 'Plusieurs boutons', title: 'Allumer depuis plusieurs endroits', text: 'Un bouton à chaque porte, une seule lampe.', off: true,
    needs: { telerupteur: [/^telerupteur/], bouton: [/^bouton poussoir/], fil: LIGHT, disjoncteur: [breaker(10)], boite: POT } },
  dehors: { icon: 'wall', place: { name: 'Façade', piece: 'dehors', at: [714, 322] }, chip: 'Dehors', title: 'Éclairer dehors', text: 'Une lumière devant la maison, dès la nuit tombée.', off: true,
    needs: { eclairage: [/^eclairage led/], tube: [/^tube irl 16/, /^tube/], derivation: JUNCTION, cable: [/^cable 3g1/] } },
  rallonge: { icon: 'strip', place: { name: 'Sol du bureau', piece: 'bureau', at: [565, 305] }, chip: 'Une rallonge', title: 'Brancher plusieurs appareils', text: 'Une rallonge ou une multiprise pour le bureau.', off: true,
    needs: { rallonge: [/^rallonge/], multiprise: [/^multiprise/] }, few: true },
}

/** Emplacements libres, pour les projets créés par la boutique. */
export const PLACES: Record<string, Place> = {
  jardin: { name: 'Jardin', piece: 'dehors', at: [28, 372] },
  mur: { name: 'Mur du salon', piece: 'salon', at: [121, 383] },
  travail: { name: 'Plan de travail', piece: 'cuisine', at: [489, 408] },
  plafond: { name: 'Plafond de la chambre', piece: 'chambre', at: [322, 212] },
  etagere: { name: 'Étagère du bureau', piece: 'bureau', at: [648, 262] },
}

export const originOf = (id: string): Origin | undefined => (Object.hasOwn(ORIGINS, id) ? ORIGINS[id] : undefined)
const placeOf = (key: string | undefined): Place | undefined => (key && Object.hasOwn(PLACES, key) ? PLACES[key] : undefined)
export const autoLines = (id: string): Line[] => Object.keys(originOf(id)?.needs ?? {}).map((auto) => ({ auto }))
export const START: SavedProject[] = Object.entries(ORIGINS).map(([id, o]) => ({ id, on: !o.off }))

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)
/** Sans les clés vides : l'original n'est remplacé que par une vraie valeur. */
const compact = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

/** Valeur de la base, écrite par l'app : relue avec prudence, une ligne abîmée ne doit pas casser le site. */
export function readHouse(value: unknown): SavedProject[] | null {
  if (!Array.isArray(value)) return null
  const seen = new Set<string>()
  return value.flatMap((v: Partial<SavedProject> | null) => {
    const id = text(v?.id)
    if (!v || !id || seen.has(id) || (!originOf(id) && !placeOf(text(v.place)))) return []
    seen.add(id)
    const lines = Array.isArray(v.lines) ? v.lines.filter((l) => l && typeof l === 'object').map((l) => compact<Line>({
      auto: text(l.auto), name: text(l.name), first: text(l.first),
      items: Array.isArray(l.items) ? l.items.filter((i) => typeof i === 'string') : undefined,
    })) : undefined
    return [compact<SavedProject>({ id, on: v.on === true, title: text(v.title), chip: text(v.chip), text: typeof v.text === 'string' ? v.text : undefined, place: text(v.place), icon: text(v.icon), lines })]
  })
}

/** Articles d'un équipement ; null : aucun dans le catalogue. */
export function needOf(projectId: string, line: Line, products: Product[]): Need | null {
  if (!line.items) {
    const patterns = line.auto ? originOf(projectId)?.needs[line.auto] : undefined
    return (patterns && findNeeds(products, [patterns])[0]) ?? null
  }
  const found = line.items.flatMap((id) => products.find((p) => p.id === id) ?? [])
  // En rupture seulement s'il n'y a rien d'autre
  const ready = found.filter((p) => p.available !== false)
  const options = (ready.length ? ready : found).map((product) => ({ product, label: product.name.trim() }))
  return options.length ? compact<Need>({ name: line.name ?? options[0]!.label, options, first: line.first }) : null
}

/** Projet prêt à afficher ; null : ni d'origine, ni placé dans la maison. */
export function toProject(saved: SavedProject, products: Product[]): Project | null {
  const origin = originOf(saved.id)
  const place = origin?.place ?? placeOf(saved.place)
  if (!place) return null
  const title = saved.title ?? origin?.title ?? ''
  return {
    id: saved.id, own: !origin, icon: origin?.icon ?? saved.icon ?? 'tool', place, title,
    chip: saved.chip ?? origin?.chip ?? title, text: saved.text ?? origin?.text ?? '',
    needs: (saved.lines ?? autoLines(saved.id)).flatMap((line) => needOf(saved.id, line, products) ?? []),
  }
}

/** Assez d'articles pour être utile : une liste automatique d'un seul article n'explique rien. */
export const isUseful = (saved: SavedProject, project: Project) =>
  project.needs.length >= (saved.lines || originOf(saved.id)?.few ? 1 : 2)

/** Projets du site. Vide : la boutique n'a rien réglé et ne vend pas de quoi équiper une maison. */
export function houseProjects(saved: SavedProject[] | null, products: Product[]): Project[] {
  const list = (saved ?? START).filter((s) => s.on).flatMap((s) => {
    const project = toProject(s, products)
    return project && isUseful(s, project) ? [project] : []
  }).slice(0, MAX_SHOWN)
  return saved || list.length > 1 ? list : []
}

/** Tous les projets, pour l'administrateur : ceux réglés, puis ceux d'origine pas encore enregistrés. */
export const allProjects = (saved: SavedProject[] | null): SavedProject[] =>
  saved ? [...saved, ...START.filter((s) => !saved.some((x) => x.id === s.id)).map((s) => ({ ...s, on: false }))] : START
