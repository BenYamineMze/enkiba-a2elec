import { describe, expect, it } from 'vitest'
import type { Product } from './api'
import { search } from './catalog'
import { entries, families, sizes, splitName } from './families'

const make = (name: string, price = 100, category = 'Rayon', more: Partial<Product> = {}): Product =>
  ({ id: name + category, name, category, price, description: '', available: true, image: null, ...more })
const names = (list: ReturnType<typeof entries>) => list.map((e) => (e.family ? `${e.family.name} ×${e.family.models.length}` : e.product.name))
const wago = [make('Borne Wago 10 entrées', 500), make('Borne Wago 2 entrées', 100), make('Borne Wago 5 entrées', 250, 'Rayon', { image: 'a' })]

describe("familles d'articles", () => {
  it('coupe le nom à la première taille', () => {
    expect(splitName('Borne Wago 5 entrées')).toEqual({ family: 'Borne Wago', model: '5 entrées' })
    expect(splitName("Boîte d'encastrement triple (pot rouge)")).toEqual({ family: "Boîte d'encastrement", model: 'triple (pot rouge)' })
    expect(splitName('Cheville n°2')).toEqual({ family: 'Cheville', model: 'n°2' })
    expect(splitName('Prise RJ45').model).toBe('')
    expect(splitName('3M ruban').model).toBe('')
  })
  it('réunit les modèles du même rayon, du plus petit au plus grand', () => {
    const all = families([...wago, make('Prise Odace 2025', 1, 'A'), make('Prise Odace 2011', 1, 'B'), make('Télérupteur')])
    expect(all.size).toBe(1)
    const [f] = [...all.values()]
    expect(f!.models.map((m) => m.label)).toEqual(['2 entrées', '5 entrées', '10 entrées'])
    expect([f!.from, f!.cover.image]).toEqual([100, 'a'])
  })
  it('range simple, double, triple dans cet ordre', () => {
    const [f] = [...families(['double', 'quadruple', 'simple', 'triple'].map((w) => make(`Boîte ${w}`))).values()]
    expect(f!.models.map((m) => m.label)).toEqual(['simple', 'double', 'triple', 'quadruple'])
  })
  it('une recherche précise montre les articles, pas la famille', () => {
    const products = [...wago, make('Télérupteur', 300)], all = families(products)
    expect(names(entries(search(products, '', '', ''), all, ''))).toEqual(['Borne Wago ×3', 'Télérupteur'])
    expect(names(entries(search(products, 'wago', '', ''), all, ''))).toEqual(['Borne Wago ×3'])
    expect(names(entries(search(products, 'wago 5', '', ''), all, ''))).toEqual(['Borne Wago 5 entrées'])
    expect(names(entries(search(products, '', '', 'down'), all, 'down'))).toEqual(['Télérupteur', 'Borne Wago ×3'])
  })
  it('propose les calibres quand la famille est longue', () => {
    const many = ['10A', '16A', '20A'].flatMap((a) => ['ABB', 'Hager', 'Merlin Gerin'].map((b) => make(`Disjoncteur ${a} ${b}`)))
    const [f] = [...families(many).values()]
    expect(sizes(f!)).toEqual(['10A', '16A', '20A'])
    expect(f!.models[2]).toMatchObject({ size: '10A', rest: 'Merlin Gerin' })
    expect(sizes([...families(wago).values()][0]!)).toEqual([])
    const [wire] = [...families([make('Fil 1,5 mm² bleu'), make('Fil 2,5 mm² vert/jaune')]).values()]
    expect(wire!.models.map((m) => [m.size, m.rest])).toEqual([['1,5 mm²', 'bleu'], ['2,5 mm²', 'vert/jaune']])
  })
})
