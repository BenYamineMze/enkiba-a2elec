import type { Role, ShopInfo } from './model'

/** Session de l'équipe, gardée sur l'appareil pour ouvrir l'app sans réseau. Jamais de mot de passe. */
export interface Tokens { access: string; refresh: string }
export interface Session {
  tokens: Tokens
  userId: string
  email: string
  firstName: string
  lastName: string
  /** null : connecté, mais la boutique n'est pas encore choisie. */
  shop: ShopInfo | null
  role: Role
  shopCount: number
  /** Administrateur de la plateforme : voit « Toutes les boutiques ». */
  superAdmin?: boolean
}

const KEY = 'enkiba.session'
const listeners = new Set<() => void>()
let cached: Session | null | undefined

export function getSession(): Session | null {
  if (cached === undefined) {
    try { cached = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null } catch { cached = null }
  }
  return cached
}

export function setSession(next: Session | null) {
  cached = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else {
    localStorage.removeItem(KEY)
    localStorage.removeItem('enkiba.pin') // le code PIN part avec la session
  }
  listeners.forEach((l) => l())
}

export function patchSession(fields: Partial<Session>) {
  const current = getSession()
  if (current) setSession({ ...current, ...fields })
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Relit la session : un autre onglet a pu renouveler les jetons ou se déconnecter. */
export function reloadSession(): Session | null {
  cached = undefined
  return getSession()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) { cached = undefined; listeners.forEach((l) => l()) }
  })
}
