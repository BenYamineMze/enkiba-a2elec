import allume from './photos/accueil.webp'
import eteint from './photos/accueil-eteint.webp'
import cables from './photos/cables.webp'
import eclairage from './photos/eclairage.webp'
import interrupteurs from './photos/interrupteurs.webp'
import prises from './photos/prises.webp'
import tableaux from './photos/tableaux.webp'

// Photos d'ambiance (licence Unsplash), pour l'accueil et les rayons. Jamais sur la fiche d'un
// article : le client croirait acheter exactement ce qu'il voit.
export const COVER = { on: allume, off: eteint }

/** `shifted` : le sujet de la photo est poussé à droite, à côté du texte ; valeur : sa hauteur dans l'image. */
export interface AislePhoto { src: string; shifted?: string }

const AISLES: [RegExp, AislePhoto][] = [
  [/tableau|protection|disjoncteur/, { src: tableaux }],
  [/\b(cables?|fils?)\b/, { src: cables }],
  [/\b(prises?|interrupteurs?)\b/, { src: prises, shifted: '50%' }],
  [/eclairage|luminaire|\b(lampes?|ampoules?)\b/, { src: eclairage, shifted: '25%' }],
  [/appareillage/, { src: interrupteurs }],
]

/** Photo de chaque rayon, d'après son nom ; undefined : le dessin. Une photo ne sert qu'une fois. */
export function aislePhotos(names: string[]): (AislePhoto | undefined)[] {
  const used = new Set<AislePhoto>()
  return names.map((name) => {
    const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    const photo = AISLES.find(([words]) => words.test(plain))?.[1]
    if (!photo || used.has(photo)) return undefined
    used.add(photo)
    return photo
  })
}
