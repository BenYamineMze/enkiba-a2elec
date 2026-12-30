import { describe, expect, it } from 'vitest'
import type { Product } from './api'
import { artFor } from './art'
import { categories, changeQuantity, listLines, listMessage, mosaic, search, total } from './catalog'
import { formatPrice, initials, whatsappLink, whatsappNumber } from './format'

const product = (name: string, category: string, price: number, id = name): Product =>
  ({ id, name, category, price, description: '', available: true })
const items = [
  product('Disjoncteur 16A Merlin Gerin', 'Tableaux', 4000),
  product('Câble 3G2.5', 'Câbles & Fils Électriques', 125000),
  product('Fil 2.5 bleu', 'Câbles & Fils Électriques', 25000),
]

describe('numéro WhatsApp', () => {
  it('complète un numéro comorien et refuse ce qui est ambigu', () => {
    expect(whatsappNumber('333 12 34')).toBe('2693331234')
    expect(whatsappNumber('269 333 12 34')).toBe('2693331234')
    expect(whatsappNumber('+33 6 12 34 56 78')).toBe('33612345678')
    expect(whatsappNumber('0033612345678')).toBe('33612345678')
    expect(whatsappNumber('0612345678')).toBeNull()
    expect(whatsappNumber('')).toBeNull()
  })
  it('laisse choisir le contact sans numéro sûr', () => {
    expect(whatsappLink('0612345678', 'a & b')).toBe('https://wa.me/?text=a%20%26%20b')
  })
})

it('formate les prix et les initiales comme l’app', () => {
  expect(formatPrice(125000)).toBe('125\u00a0000')
  expect(formatPrice(250)).toBe('250')
  expect(initials('A2elec')).toBe('A2')
  expect(initials('Quincaillerie du Port')).toBe('QP')
  expect(initials('  ')).toBe('?')
})

describe('dessin de l’article', () => {
  it.each([
    ['Disjoncteur Différentiel 63A ager', 'dd'], ['Disjoncteur 10A Hager', 'dj'], ['Wago À 5 Entré', 'wago'],
    ['Interupteur Simple Encastré', 'switch'], ['Rj45', 'rj'], ['Coffret 2R VIDE', 'panel'], ['Pot rouge triplé', 'pot'],
    ['Boite De Dérivation 80*80', 'jbox'], ['Spot Led', 'spot'], ['Éclairage Led', 'bulb'], ['Gaine de 16mm', 'duct'],
    ['Embout Moulure 32/12', 'trunk'], ['Tube IRL 16mm', 'tube'], ['Cable 6mm2', 'cable'], ['Fil 2.5 🔵', 'coil'],
    ['Cabl 5G1.5', 'cable'], ['Douille', 'bulb'], ['Plaque Odace', 'switch'], ['Riz parfumé 5 kg', 'box'],
  ])('%s → %s', (name, kind) => expect(artFor(name, '').kind).toBe(kind))
  it('reconnaît la couleur du fil et retombe sur la catégorie', () => {
    expect(artFor('Fil 2.5 💚 💛', '').svg).toContain('#3f9a43')
    expect(artFor('Fil 1.5 ⚫', '').svg).toContain('#33363c')
    expect(artFor('Référence 12', 'Éclairage').kind).toBe('bulb')
    expect(artFor('Scotch', 'Appareillage').kind).toBe('box')
    expect(artFor('Appareillage', '').kind).toBe('switch')
  })
  it('n’injecte jamais le nom saisi dans le SVG', () => {
    expect(artFor('Disjoncteur <script>16A', '').svg).not.toContain('script')
  })
})

describe('catalogue', () => {
  it('groupe les rayons, les plus fournis d’abord', () => {
    const c = categories([...items, product('Colle', ' ', 900)])
    expect(c.map((x) => [x.name, x.count, x.from])).toEqual([
      ['Câbles & Fils Électriques', 2, 25000], ['Autres articles', 1, 900], ['Tableaux', 1, 4000]])
  })
  it('cherche sans accents, dans tous les mots', () => {
    expect(search(items, 'cable 2.5', '', '').map((p) => p.name)).toEqual(['Câble 3G2.5', 'Fil 2.5 bleu'])
    expect(search(items, 'fil', '', '').map((p) => p.name)).toEqual(['Fil 2.5 bleu', 'Câble 3G2.5'])
    expect(search(items, '', 'Tableaux', '')).toHaveLength(1)
    expect(search(items, '', '', 'up').map((p) => p.price)).toEqual([4000, 25000, 125000])
    expect(items[0]!.price).toBe(4000) // le tri ne modifie pas le catalogue
  })
  it('remplit la mosaïque sans trou, quel que soit le nombre de rayons', () => {
    for (let n = 1; n <= 30; n++) {
      const spans = mosaic(n)
      expect(spans).toHaveLength(n)
      const cells = spans.reduce<number>((s, x) => s + (x === 'big' ? 4 : x), 0)
      expect(cells % 4).toBe(0)
    }
  })
})

it('gère la liste et son message', () => {
  let list = changeQuantity({}, 'Fil 2.5 bleu', 1)
  list = changeQuantity(list, 'Fil 2.5 bleu', 1)
  list = changeQuantity(list, 'retiré du site', 1)
  const lines = listLines(list, items)
  expect(total(lines)).toBe(50000)
  expect(listMessage(lines)).toBe('Bonjour, voici ma liste :\n- 2 × Fil 2.5 bleu\nTotal affiché sur le site : 50\u00a0000 KMF')
  expect(changeQuantity({ a: 1 }, 'a', -1)).toEqual({})
  expect(changeQuantity({ a: 999 }, 'a', 1)).toEqual({ a: 999 })
})
