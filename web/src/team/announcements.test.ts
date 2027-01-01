import { expect, it } from 'vitest'
import { cleanNews, isOver } from './announcements'

it('nettoie les annonces avant de les enregistrer', () => {
  expect(cleanNews([{ text: '  Arrivage\n de câbles ', until: '' }, { text: ' ', until: '2027-01-31' }, { text: 'Promo', until: '2027-01-31' }]))
    .toEqual([{ text: 'Arrivage de câbles', until: null }, { text: 'Promo', until: '2027-01-31' }])
  expect(() => cleanNews([{ text: 'x'.repeat(81), until: null }])).toThrow('trop longue')
  expect(() => cleanNews(Array(6).fill({ text: 'a', until: null }))).toThrow('5 annonces')
})
it('une annonce reste affichée son dernier jour', () => {
  expect(isOver({ text: 'a', until: '2027-01-31' }, '2027-01-31')).toBe(false)
  expect(isOver({ text: 'a', until: '2027-01-31' }, '2027-02-01')).toBe(true)
  expect(isOver({ text: 'a', until: null }, '2027-02-01')).toBe(false)
})
