import { expect, it } from 'vitest'
import type { Product as SiteProduct } from '../api'
import { autoLines, type SavedProject } from '../projects'
import { cleanProject, siteProducts } from './house'
import type { Product } from './model'

const make = (name: string): SiteProduct => ({ id: name, name, category: '', price: 100, description: '', available: null })
const shop = [make('Fil 2,5 mm² bleu'), make('Disjoncteur 20A Hager'), make('Prise simple encastrée')]
const own: SavedProject = { id: 'perso-1', on: true, title: '  Installer   un ventilateur ', chip: '', text: ' ', place: 'plafond', icon: 'fan', lines: [{ name: ' La prise ', items: ['Prise simple encastrée'], first: 'retiré' }] }

it("n'enregistre que ce qui change de l'original", () => {
  expect(cleanProject({ id: 'prise', on: true, title: 'Ajouter une prise', chip: ' ', lines: autoLines('prise') }, shop)).toEqual({ id: 'prise', on: true })
  expect(cleanProject({ id: 'prise', on: true, text: '' }, shop)).toEqual({ id: 'prise', on: true, text: '' })
  const lines = [{ auto: 'fil' }, { auto: 'prise', name: 'La prise', items: ['Prise simple encastrée'], first: 'Prise simple encastrée' }]
  expect(cleanProject({ id: 'prise', on: true, lines }, shop)).toEqual({ id: 'prise', on: true, lines })
})
it('complète et nettoie un projet créé', () => {
  expect(cleanProject(own, shop)).toEqual({ id: 'perso-1', on: true, title: 'Installer un ventilateur', chip: 'Installer un ventilate', place: 'plafond', icon: 'fan', lines: [{ name: 'La prise', items: ['Prise simple encastrée'] }] })
})
it('refuse un projet sans titre, ou affiché sans article', () => {
  expect(() => cleanProject({ ...own, title: ' ' }, shop)).toThrow('titre')
  expect(() => cleanProject({ ...own, lines: [] }, shop)).toThrow('articles')
  expect(cleanProject({ ...own, on: false, lines: [] }, shop).lines).toBeUndefined()
  expect(() => cleanProject({ id: 'rallonge', on: true }, shop)).toThrow('articles')
})
it('montre le catalogue comme sur le site', () => {
  const row = { id: 'a', name: 'A', category: '', description: null, price: 5, quantity: 0 } as Product
  expect(siteProducts([row, { ...row, id: 'b' }], { hidden: ['b'], showStock: true })).toEqual([{ id: 'a', name: 'A', category: '', description: '', price: 5, image: null, available: false }])
  expect(siteProducts([row], { hidden: [], showStock: false })[0]!.available).toBeNull()
})
