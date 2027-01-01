import { describe, expect, it } from 'vitest'
import type { Product } from './api'
import { listLines, listMessage, packKey, total } from './catalog'
import { feastFor, feastProducts } from './party'
import { bestBuy, cartons, inCartons } from './packs'

const nbsp = '\u00a0'
const product = (id: string, more: Partial<Product> = {}): Product => ({ id, name: id, category: '', description: '', price: 500, available: true, ...more })
const pack = { size: 12, price: 5000 }

it('dit les pièces en cartons', () => {
  expect([0, 1, 12, 27].map((n) => inCartons(n, 12))).toEqual(['0 pièce', '1 pièce', '1 carton de 12', '2 cartons de 12 et 3 pièces'])
  expect(cartons(1, 6)).toBe('1 carton de 6')
})

it('choisit le moins cher pour avoir assez de pièces', () => {
  expect(bestBuy(5, 500, null)).toEqual({ packs: 0, pieces: 5, total: 2500 })
  expect(bestBuy(14, 500, pack)).toEqual({ packs: 1, pieces: 2, total: 6000 })
  expect(bestBuy(23, 500, pack)).toEqual({ packs: 2, pieces: 0, total: 10000 })
  expect(bestBuy(10, 500, pack)).toEqual({ packs: 1, pieces: 0, total: 5000 })
  // Carton plus cher qu'à la pièce : jamais proposé
  expect(bestBuy(12, 500, { size: 12, price: 7000 })).toEqual({ packs: 0, pieces: 12, total: 6000 })
})

describe('ma liste', () => {
  const rice = product('Riz', { pack })
  it('sépare cartons et pièces, avec le bon total', () => {
    const lines = listLines({ Riz: 3, [packKey('Riz')]: 2 }, [rice])
    expect(lines.map((l) => [l.quantity, l.price, l.pack])).toEqual([[2, 5000, 12], [3, 500, undefined]])
    expect(total(lines)).toBe(11500)
    expect(listMessage(lines)).toBe(`Bonjour, voici ma liste :\n- 2 cartons de 12 × Riz\n- 3 × Riz\nTotal affiché sur le site : 11${nbsp}500 KMF`)
  })
  it("oublie les cartons d'un article qui ne se vend plus ainsi", () => {
    expect(listLines({ [packKey('Riz')]: 2 }, [product('Riz')])).toEqual([])
  })
})

describe('préparer une fête', () => {
  const rice = product('Riz', { feast: 0.5 }), water = product('Eau', { feast: 200, pack: { size: 24, price: 6000 } })
  it('demande au moins deux articles réglés et disponibles', () => {
    expect(feastProducts([rice, water, product('Sel')])).toEqual([rice, water])
    expect(feastProducts([rice, { ...water, available: false }])).toEqual([])
  })
  it('suit le nombre d’invités, arrondi au-dessus', () => {
    expect(feastFor([rice, water], 50).map((s) => [s.packs, s.pieces])).toEqual([[0, 1], [4, 4]])
    expect(feastFor([rice, water], 200).map((s) => [s.packs, s.pieces])).toEqual([[0, 1], [17, 0]])
    // 0,07 × 100 vaut 7,000000000000001 en machine : pas une pièce de plus
    expect(feastFor([product('Sel', { feast: 7 })], 100)[0]!.pieces).toBe(7)
  })
})
