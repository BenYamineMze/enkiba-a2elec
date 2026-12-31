import { expect, it } from 'vitest'
import type { Product } from './api'
import { allProjects, houseProjects, readHouse, START, type SavedProject } from './projects'
import { proposed } from './needs'

const make = (name: string, price = 100, available: boolean | null = true): Product => ({ id: name, name, category: '', price, description: '', available })
const shop = [
  make('Fil 1,5 mm² bleu', 27000), make('Fil 1,5 mm² gris', 20000), make('Fil 2,5 mm² rouge', 25000),
  make('Disjoncteur 10A ABB', 5000), make('Disjoncteur 10A Merlin Gerin', 4000, false), make('Disjoncteur 20A Hager', 8000),
  make('Disjoncteur différentiel 63A Hager', 40000), make('Différentiel 40A Hager', 21500),
  make('Interrupteur simple encastré', 3500), make('Interrupteur double en saillie', 5000), make('Prise RJ45', 4000), make('Câble 3G1,5 mm²', 80000),
]
const needs = (id: string, list = shop, saved: SavedProject[] | null = null) =>
  houseProjects(saved, list).find((p) => p.id === id)?.needs.map((n) => `${n.name}: ${n.options.map((o) => o.label).join(', ')}`)

it('trouve les articles de chaque projet dans le catalogue', () => {
  expect(needs('lampe')).toEqual(['Fil 1,5 mm²: bleu, gris', 'Disjoncteur 10A ABB: Disjoncteur 10A ABB', 'Interrupteur simple encastré: Interrupteur simple encastré'])
  expect(needs('tableau')).toEqual(['Différentiel 40A Hager: Différentiel 40A Hager', 'Disjoncteur: 10A ABB, 20A Hager'])
})
it('comprend d’autres façons d’écrire', () => {
  const other = [make('FIL 1.5 noir'), make('Disjoncteur Hager 10 A'), make('Câble 3G6 mm²'), make('Disjoncteur 32A ABB'), make('Câble 16 mm²'), make('Câble 3G2,5 mm²')]
  expect(needs('lampe', other)).toEqual(['FIL 1.5 noir: FIL 1.5 noir', 'Disjoncteur Hager 10 A: Disjoncteur Hager 10 A'])
  expect(needs('plaque', other)).toEqual(['Câble 3G6 mm²: Câble 3G6 mm²', 'Disjoncteur 32A ABB: Disjoncteur 32A ABB'])
})
it('laisse de côté un projet sans assez d’articles, et la maison entière hors électricité', () => {
  expect(houseProjects(null, shop).map((p) => p.id)).toEqual(['lampe', 'lumiere', 'prise', 'tableau'])
  expect(houseProjects(null, [make('Riz 5 kg'), make('Savon'), make('Prise RJ45')])).toEqual([])
})
it('suit le réglage de la boutique : ordre, textes, articles et article proposé', () => {
  const saved: SavedProject[] = [
    { id: 'prise', on: true, title: 'Une prise de plus', lines: [{ auto: 'fil' }, { auto: 'disjoncteur', name: 'Le disjoncteur', items: ['Disjoncteur 20A Hager', 'Disjoncteur 10A ABB', 'Disjoncteur 10A Merlin Gerin', 'disparu'], first: 'Disjoncteur 20A Hager' }] },
    { id: 'lampe', on: false },
    { id: 'perso-1', on: true, title: 'Ventilateur', place: 'plafond', icon: 'fan', lines: [{ name: 'La commande', items: ['Interrupteur simple encastré'] }] },
  ]
  const list = houseProjects(saved, shop)
  expect(list.map((p) => [p.id, p.title, p.own])).toEqual([['prise', 'Une prise de plus', false], ['perso-1', 'Ventilateur', true]])
  expect(needs('prise', shop, saved)).toEqual(['Fil 2,5 mm² rouge: Fil 2,5 mm² rouge', 'Le disjoncteur: Disjoncteur 20A Hager, Disjoncteur 10A ABB'])
  expect(proposed(list[0]!.needs[1]!).name).toBe('Disjoncteur 20A Hager')
  expect(proposed(houseProjects(null, shop)[0]!.needs[0]!).name).toBe('Fil 1,5 mm² gris')
})
it('retire un équipement dont les articles ont disparu, puis le projet vide', () => {
  expect(houseProjects([{ id: 'prise', on: true, lines: [{ name: 'La prise', items: ['disparu'] }] }], shop)).toEqual([])
})
it('relit le réglage avec prudence', () => {
  expect(readHouse(null)).toBeNull()
  expect(readHouse({})).toBeNull()
  expect(readHouse([null, 5, { id: 'inconnu', on: true }, { id: 'toString', on: true }, { id: 'prise', on: 'oui', title: 5, lines: [null, { items: [1, 'a'] }] }, { id: 'prise', on: true }]))
    .toEqual([{ id: 'prise', on: false, lines: [{ items: ['a'] }] }])
})
it('garde éteint un projet d’origine que la boutique n’a pas encore vu', () => {
  expect(allProjects(null)).toEqual(START)
  const all = allProjects([{ id: 'prise', on: true }])
  expect(all).toHaveLength(START.length)
  expect(all.filter((p) => p.on).map((p) => p.id)).toEqual(['prise'])
})
