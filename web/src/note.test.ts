import { expect, it } from 'vitest'
import type { Product } from './api'
import { noteFor } from './note'

const product = (name: string, category: string, available = true): Product =>
  ({ id: name, name, category, price: 1000, description: '', available })
const shop = [
  product('Ampoule 8 W', 'Éclairage'), product('Douille', 'Éclairage'), product('Gaine 16 mm', 'Gaines', false),
  product('Gaine 20 mm', 'Gaines'), product('Disjoncteur différentiel 40A', 'Tableaux'), product('Peigne', 'Tableaux'),
]
const lines = (n: number) => Array.from({ length: n }, (_, i) => ({ product: product(`Article ${i + 1}`, 'Rayon'), quantity: i + 1 }))

it('montre un exemple par rayon, en stock et au nom court, tant que la liste est vide', () => {
  const note = noteFor([], shop)
  expect(note.title).toBe('Par exemple')
  expect(note.rows.map((r) => r.name)).toEqual(['Ampoule 8 W', 'Gaine 20 mm', 'Peigne'])
})

it('montre la vraie liste du client, sans dire qu’elle est déjà envoyée', () => {
  const note = noteFor(lines(4), shop)
  expect(note).toMatchObject({ title: 'Ma liste', end: 'Prête à envoyer' })
  expect(note.rows).toHaveLength(4)
  expect(note.rows[3]).toEqual({ name: 'Article 4', quantity: 4 })
})

it('résume les articles en trop et raccourcit les noms longs', () => {
  expect(noteFor(lines(6), shop).rows[3]).toEqual({ name: 'et 3 autres articles', quantity: null })
  const [row] = noteFor([{ product: shop[4]!, quantity: 1 }], shop).rows
  expect(row!.name.length).toBeLessThanOrEqual(19)
  expect(row!.name).toMatch(/…$/)
})

it('ne casse pas sans aucun article', () => {
  expect(noteFor([], []).rows).toEqual([])
})
