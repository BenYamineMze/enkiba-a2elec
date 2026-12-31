import { expect, it } from 'vitest'
import { parseSocial } from './socials'

it('accepte un nom de compte ou un lien copié', () => {
  expect(parseSocial('tiktok', ' @a2elec ')).toBe('https://www.tiktok.com/@a2elec')
  expect(parseSocial('tiktok', 'https://www.tiktok.com/@a2elec?_t=abc&_r=1')).toBe('https://www.tiktok.com/@a2elec')
  expect(parseSocial('tiktok', 'https://vm.tiktok.com/ZMabc/')).toBe('https://vm.tiktok.com/ZMabc')
  expect(parseSocial('facebook', 'facebook.com/a2elec')).toBe('https://www.facebook.com/a2elec')
  expect(parseSocial('facebook', 'https://m.facebook.com/profile.php?id=100012&ref=x')).toBe('https://www.facebook.com/profile.php?id=100012')
  expect(parseSocial('facebook', 'https://www.facebook.com/share/18Ab/?mibextid=x')).toBe('https://www.facebook.com/share/18Ab')
  expect(parseSocial('instagram', 'http://instagram.com/a2.elec/?igsh=abc')).toBe('https://www.instagram.com/a2.elec')
  expect(parseSocial('instagram', '  ')).toBeNull()
})
it('refuse un lien qui mène ailleurs', () => {
  for (const bad of ['https://exemple.com/a2elec', 'https://facebook.com.exemple.com/x', 'https://exemple-facebook.com/x', 'javascript:alert(1)', 'https://www.facebook.com/', 'facebook.com', 'https://www.facebook.com/profile.php', 'deux mots', 'https://www.tiktok.com/@a2elec'])
    expect(() => parseSocial('facebook', bad), bad).toThrow('Lien Facebook invalide')
})
it('un lien enregistré se relit sans changer', () => {
  for (const [n, t] of [['tiktok', '@a'], ['facebook', 'https://facebook.com/profile.php?id=5'], ['instagram', 'a.b']] as const) {
    const link = parseSocial(n, t)!
    expect(parseSocial(n, link)).toBe(link)
  }
})
