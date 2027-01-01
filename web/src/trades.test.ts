import { describe, expect, it } from 'vitest'
import type { Product } from './api'
import { artFor } from './art'
import { categories } from './catalog'
import { outfitParts } from './outfits'
import { readTrade } from './trades'

const product = (name: string, category = '', available: boolean | null = true): Product =>
  ({ id: name, name, category, price: 1000, description: '', available })

it('lit le métier : absent, connu, inconnu', () => {
  expect(readTrade(undefined)).toBe('electrical')
  expect(readTrade('food')).toBe('food')
  expect(readTrade('boulangerie')).toBe('general')
  expect(readTrade('toString')).toBe('general')
})

describe('dessin selon le métier', () => {
  it.each([
    ['Riz parfumé 25 kg', 'sack'], ['Huile végétale 5 L', 'jug'], ["Sardines à l'huile", 'fish'], ['Tomate concentrée', 'can'],
    ['Lait concentré', 'can'], ['Pâtes 500 g', 'pasta'], ['Eau 1,5 L', 'bottles'], ['Savon au lait', 'soap'], ['Plaque de chocolat', 'box'], ['Boîte de thon', 'fish'],
  ])('alimentation : %s → %s', (name, kind) => expect(artFor(name, '', 'food').kind).toBe(kind))
  it.each([
    ['Robe longue rouge', 'dress'], ['Boubou brodé', 'boubou'], ['Salouva', 'salouva'], ['Chemise rayée', 'shirt'], ['T-shirt corail', 'tee'],
    ['Jean droit', 'pants'], ['Jupe fleurie', 'skirt'], ['Ceinture', 'box'],
  ])('vêtements : %s → %s', (name, kind) => expect(artFor(name, '', 'clothing').kind).toBe(kind))
  it('commerce général : les deux, sans électricité', () => {
    expect(artFor('Riz 5 kg', '', 'general').kind).toBe('sack')
    expect(artFor('Robe', '', 'general').kind).toBe('dress')
    expect(artFor('Prise', '', 'general').kind).toBe('box')
  })
  it('suit la couleur et le motif, sans reprendre le nom saisi', () => {
    expect(artFor('Robe verte à fleurs', '', 'clothing').svg).toContain('#1f8a5f')
    expect(artFor('Robe verte à fleurs', '', 'clothing').svg).toContain('url(#flowers)')
    expect(artFor('Riz <script>', '', 'food').svg).not.toContain('script')
  })
  it('donne aussi son dessin au rayon', () => {
    expect(categories([product('Robe', 'Femme')], 'clothing')[0]!.art.kind).toBe('dress')
  })
})

describe('composer une tenue', () => {
  const shirt = product('Chemise en lin'), jeans = product('Jean droit'), skirt = product('Jupe longue')
  it('sépare les hauts et les bas, sans les ruptures', () => {
    expect(outfitParts([shirt, jeans, skirt, product('Robe'), product('T-shirt', '', false)])).toEqual([[shirt], [jeans, skirt]])
  })
  it('se sert du rayon quand le nom ne dit rien', () => {
    const top = product('Modèle Lila', 'Hauts')
    expect(outfitParts([top, jeans, skirt])).toEqual([[top], [jeans, skirt]])
  })
  it('écarte un ensemble, et ne propose rien sans assez de choix', () => {
    expect(outfitParts([shirt, jeans, product('Ensemble chemise et short')])).toBeNull()
    expect(outfitParts([shirt, skirt])).toBeNull()
  })
})
