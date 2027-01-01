import { initials } from '../format'
import type { Session } from './session'

type Person = Pick<Session, 'firstName' | 'lastName' | 'email'>

/** « mze.ben.km@… » → [« mze », « ben », « km »] */
const emailWords = (email: string) => (email.split('@')[0] ?? '').split(/[._+-]+/).filter((w) => /\p{L}/u.test(w))
const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()

/** Prénom du profil, sinon tiré de l'e-mail, comme dans l'app Android. */
export const firstName = (p: Person) => p.firstName.trim() || capital(emailWords(p.email)[0] ?? '')
export const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim() || firstName(p) || 'Mon compte'
export function userInitials(p: Person): string {
  const words = `${p.firstName} ${p.lastName}`.trim() ? [p.firstName, p.lastName] : emailWords(p.email).slice(0, 2)
  const letters = words.map((w) => w.trim().charAt(0).toUpperCase()).join('')
  return letters || initials(p.email)
}
