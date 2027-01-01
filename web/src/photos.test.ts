import { expect, it } from 'vitest'
import { aislePhotos } from './photos'

const seen = (...names: string[]) => aislePhotos(names).map((p) => p?.src.match(/(\w+)\.webp/)?.[1])

it('donne une photo aux rayons reconnus, un dessin aux autres', () => {
  expect(seen('Tableaux & Protections', 'Câbles & Fils', 'Interrupteurs & Prises', 'Éclairage', 'Appareillage')).toEqual(['tableaux', 'cables', 'prises', 'eclairage', 'interrupteurs'])
  expect(seen('Gaines & Tubes', 'Boîtiers & Boîtes', 'Profilés', 'Moulures & Accessoires')).toEqual([undefined, undefined, undefined, undefined])
})
it("n'utilise jamais deux fois la même photo", () => {
  expect(seen('Câbles', 'Fils')).toEqual(['cables', undefined])
})
