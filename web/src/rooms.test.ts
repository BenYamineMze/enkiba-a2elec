import { expect, it } from 'vitest'
import type { Product } from './api'
import { cheapest, rooms } from './rooms'

const make = (name: string, price = 100, available: boolean | null = true): Product => ({ id: name, name, category: '', price, description: '', available })
const shop = [
  make('Fil 1,5 mm² bleu', 27000), make('Fil 1,5 mm² gris', 20000), make('Fil 2,5 mm² rouge', 25000),
  make('Disjoncteur 10A ABB', 5000), make('Disjoncteur 10A Merlin Gerin', 4000, false), make('Disjoncteur 20A Hager', 8000),
  make('Disjoncteur différentiel 63A Hager', 40000), make('Différentiel 40A Hager', 21500),
  make('Interrupteur simple encastré', 3500), make('Interrupteur double en saillie', 5000), make('Prise RJ45', 4000), make('Câble 3G1,5 mm²', 80000),
]
const needs = (id: string, list = shop) => rooms(list).find((r) => r.id === id)?.needs.map((n) => `${n.name}: ${n.options.map((o) => o.label).join(', ')}`)

it('trouve les articles de chaque pièce dans le catalogue', () => {
  expect(needs('salon')).toEqual(['Fil 1,5 mm²: bleu, gris', 'Disjoncteur 10A ABB: Disjoncteur 10A ABB', 'Interrupteur simple encastré: Interrupteur simple encastré'])
  expect(needs('entree')).toEqual(['Différentiel 40A Hager: Différentiel 40A Hager', 'Disjoncteur: 10A ABB, 20A Hager'])
})
it('propose le modèle le moins cher', () => {
  expect(cheapest(rooms(shop)[0]!.needs[0]!).name).toBe('Fil 1,5 mm² gris')
})
it('laisse de côté une pièce sans assez d’articles, et la maison entière hors électricité', () => {
  expect(rooms(shop).map((r) => r.id)).toEqual(['salon', 'chambre', 'entree'])
  expect(rooms([make('Riz 5 kg'), make('Savon'), make('Prise RJ45')])).toEqual([])
})
it('comprend d’autres façons d’écrire', () => {
  const other = [make('FIL 1.5 noir'), make('Disjoncteur Hager 10 A'), make('Câble 3G6 mm²'), make('Disjoncteur 32A ABB'), make('Câble 16 mm²'), make('Câble 3G2,5 mm²')]
  expect(needs('salon', other)).toEqual(['FIL 1.5 noir: FIL 1.5 noir', 'Disjoncteur Hager 10 A: Disjoncteur Hager 10 A'])
  expect(needs('cuisine', other)).toEqual(['Câble 3G6 mm²: Câble 3G6 mm²', 'Disjoncteur 32A ABB: Disjoncteur 32A ABB'])
})
