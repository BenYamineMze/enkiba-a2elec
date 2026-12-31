import { expect, it } from 'vitest'
import { directionsLink } from '../format'
import { parsePlace, placeText } from './location'

it('lit une position collée depuis Google Maps', () => {
  expect(parsePlace(' -11.702161234, 43.25506 ')).toEqual({ lat: -11.70216, lng: 43.25506 })
  expect(parsePlace('(-11.7, 43.25)')).toEqual({ lat: -11.7, lng: 43.25 })
  expect(parsePlace('  ')).toBeNull()
  expect(parsePlace(placeText({ lat: -11.70216, lng: 43.25506 }))).toEqual({ lat: -11.70216, lng: 43.25506 })
  for (const bad of ['Moroni', '-11.7', '95, 43', '-11.7, 200', '-11,70216, 43,25506', 'https://maps.app.goo.gl/x']) expect(() => parsePlace(bad)).toThrow('Position invalide')
})
it("l'itinéraire vise la position, sinon l'adresse", () => {
  const to = (link: string | null) => new URL(link!).searchParams.get('destination')
  expect(to(directionsLink({ address: 'Moroni', location: { lat: -11.7, lng: 43.25 } }))).toBe('-11.7,43.25')
  expect(to(directionsLink({ address: 'Moroni\nMboueni & port' }))).toBe('Moroni, Mboueni & port')
  expect(directionsLink({ address: ' ', location: null })).toBeNull()
})
