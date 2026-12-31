import { expect, it } from 'vitest'
import type { Product } from './api'
import { goesWith } from './goesWith'

const make = (name: string, available: boolean | null = true): Product => ({ id: name, name, category: '', price: 100, description: '', available })
const shop = [
  'Moulure 32×12', 'Moulure 52×20', 'Angle plat 32×12', 'Angle plat 52×20', 'Embout de moulure 32×12', 'Boîtier Iboco 32×12,5 simple',
  'Fil 1,5 mm² bleu', 'Fil 1,5 mm² rouge', 'Fil 2,5 mm² bleu', 'Disjoncteur 10A Hager', 'Disjoncteur 10A Legrand', 'Disjoncteur 20A Hager',
  'Peigne monophasé Legrand', 'Coffret vide 1 rangée', 'Ruban adhésif isolant',
].map((name) => make(name))
const names = (name: string, list = shop) => goesWith(list.find((p) => p.name === name)!, list).map((n) => n.name)

it('garde la même taille pour les moulures', () => {
  expect(names('Moulure 32×12')).toEqual(['Angle plat 32×12', 'Embout de moulure 32×12'])
  expect(names('Boîtier Iboco 32×12,5 simple')).toEqual(['Moulure 32×12', 'Embout de moulure 32×12', 'Angle plat 32×12'])
  expect(names('Angle plat 52×20')).toEqual(['Moulure 52×20'])
})
it('associe la bonne section au calibre', () => {
  expect(names('Disjoncteur 10A Legrand')[0]).toBe('Fil 1,5 mm²')
  expect(names('Disjoncteur 20A Hager')[0]).toBe('Fil 2,5 mm² bleu')
  expect(names('Fil 1,5 mm² bleu')).toEqual(['Disjoncteur 10A'])
})
it('ne propose un peigne que pour sa marque', () => {
  expect(names('Disjoncteur 10A Legrand')).toContain('Peigne monophasé Legrand')
  expect(names('Disjoncteur 10A Hager')).not.toContain('Peigne monophasé Legrand')
  expect(names('Peigne monophasé Legrand')).toEqual(['Disjoncteur 10A Legrand', 'Coffret vide 1 rangée'])
})
it('ne propose ni article en rupture, ni rien quand rien ne va avec', () => {
  expect(names('Angle plat 52×20', shop.map((p) => (p.name === 'Moulure 52×20' ? make(p.name, false) : p)))).toEqual([])
  expect(names('Ruban adhésif isolant')).toEqual([])
})
