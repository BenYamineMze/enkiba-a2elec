import type { Product } from './api'
import { normalize } from './format'
import { breaker, findNeeds, POT, type Need } from './rooms'

// « À prendre avec » : articles qui complètent celui de la fiche, trouvés par leur nom comme dans
// la maison interactive. Rien à saisir.

const MAX = 4
type Rule = [when: RegExp, needs: (size: RegExpExecArray) => RegExp[][]]

const wire = (section: string) => [new RegExp(`^fil .*\\b${section}\\b`)]
const LIGHT = wire('1[.,]5'), POWER = wire('2[.,]5'), THICK = [/^(cable|fil) (.*[ g])?6( ?mm|$)/]
const TUBE16 = [/^gaine .*\b16\b/], TUBE20 = [/^gaine .*\b20\b/]
const WAGO = [/wago 3\b/, /wago/], JUNCTION = [/^boite de derivation/]
const COMB = [/^peigne/], CASE = [/^coffret/, /^tableau/], RCD = [/^(interrupteur )?differentiel .*\b40 ?a\b/, /^(interrupteur )?differentiel/]
const FLUSH_SWITCH = [/^interrupteur simple encastr/], FLUSH_SOCKET = [/^prise simple encastr/]
const TRUNKING = [/^moulure/]

/** Moulures et accessoires : même largeur et même hauteur, sans les décimales (32×12,5 va avec 32×12). */
const sized = (start: string, [, w, h]: RegExpExecArray) => [new RegExp(`^${start}.*\\b${w} ?[x×] ?${h}\\b`)]
const SIZE = String.raw`.*?\b(\d+) ?[x×] ?(\d+)`

/** Première règle qui reconnaît le nom (sans accents ni majuscules). */
const RULES: Rule[] = [
  [new RegExp(`^moulure${SIZE}`), (s) => [sized('angle exterieur', s), sized('angle interieur', s), sized('angle plat', s), sized('embout', s)]],
  [new RegExp(`^(?:angle|embout|boitier)${SIZE}`), (s) => [sized('moulure', s), sized('embout', s), sized('angle interieur', s), sized('angle exterieur', s), sized('angle plat', s)]],
  [/^(interrupteur )?differentiel|^disjoncteur diff/, () => [CASE, [/^disjoncteur (?!diff)/], COMB]],
  [/^disjoncteur .*\b(10|16) ?a\b/, () => [LIGHT, COMB, CASE, RCD]],
  [/^disjoncteur .*\b20 ?a\b/, () => [POWER, COMB, CASE, RCD]],
  [/^disjoncteur .*\b32 ?a\b/, () => [THICK, COMB, CASE, RCD]],
  [/^coffret|^tableau/, () => [RCD, [/^disjoncteur (?!diff)/], COMB]],
  [/^peigne/, () => [[/^disjoncteur (?!diff)/], RCD, CASE]],
  [/^(fil|cable) (.*[ g])?1[.,]5\b/, () => [[breaker(10), breaker(16)], TUBE16, WAGO, FLUSH_SWITCH]],
  [/^(fil|cable) (.*[ g])?2[.,]5\b/, () => [[breaker(20)], TUBE20, WAGO, FLUSH_SOCKET]],
  [/^(cable|fil) (.*[ g])?6( ?mm|$)/, () => [[breaker(32)], TUBE20, JUNCTION]],
  [/^tube .*\b(16|20)\b/, () => [LIGHT, POWER, JUNCTION]],
  [/^gaine .*\b16\b/, () => [LIGHT, POT, JUNCTION]],
  [/^gaine .*\b20\b/, () => [POWER, POT, JUNCTION]],
  [/odace/, () => [[/^plaque .*odace/], [/^interrupteur .*odace/], [/^prise .*odace/], POT]],
  [/^prise .*rj ?45/, () => [POT, TUBE16]],
  [/^interrupteur .*saillie/, () => [TRUNKING, LIGHT, WAGO]],
  [/^prise .*saillie/, () => [TRUNKING, POWER, WAGO]],
  [/^(interrupteur|bouton)/, () => [POT, LIGHT, WAGO]],
  [/^prise /, () => [POT, POWER, WAGO]],
  [/^(boite d.encastrement|pot\b)/, () => [FLUSH_SWITCH, FLUSH_SOCKET, TUBE16]],
  [/^boite de derivation/, () => [WAGO, TUBE16, LIGHT]],
  [/wago/, () => [JUNCTION, LIGHT, POWER]],
  [/^ampoule/, () => [[/^douille/]]],
  [/^douille/, () => [[/^ampoule/], LIGHT, WAGO]],
  [/^(spot|panneau led|eclairage)/, () => [FLUSH_SWITCH, LIGHT, WAGO]],
  [/^telerupteur/, () => [[/^bouton poussoir/], LIGHT, CASE]],
]

/** Un peigne se branche sur les disjoncteurs de sa marque ; les autres articles se mélangent. */
const BRAND = /abb|debflex|eur.?ohm|hager|legrand|merlin|schneider/
const brandOf = (p: Product) => BRAND.exec(normalize(p.name))?.[0]
const isComb = (p: Product) => /^peigne/.test(normalize(p.name))
const fits = (a: Product, b: Product) => !(isComb(a) || (isComb(b) && brandOf(a))) || brandOf(a) === brandOf(b) || !/^(peigne|(interrupteur )?diff|disj)/.test(normalize(b.name))

/** Au plus quatre articles en stock à proposer avec `product` ; vide : rien d'évident. */
export function goesWith(product: Product, products: Product[]): Need[] {
  const name = normalize(product.name.trim())
  for (const [when, needs] of RULES) {
    const match = when.exec(name)
    if (!match) continue
    return findNeeds(products.filter((p) => p.available !== false && fits(product, p)), needs(match))
      .filter((need) => need.options.every((o) => o.product.id !== product.id)).slice(0, MAX)
  }
  return []
}
