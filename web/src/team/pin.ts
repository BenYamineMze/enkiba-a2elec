import { getSession } from './session'

// Code PIN facultatif, propre à cet appareil et à ce compte. Il cache l'app à qui prend le téléphone ;
// le code n'est jamais enregistré, seulement son empreinte, effacée à la déconnexion.

export const PIN_LENGTH = 4
export const MAX_FAILURES = 5
export const TIMEOUT_MS = 2 * 60_000
const KEY = 'enkiba.pin'
const ITERATIONS = 200_000

interface Saved { userId: string; salt: string; hash: string; failures: number }

function read(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return saved && saved.userId === getSession()?.userId ? saved : null
  } catch { return null }
}
const write = (saved: Saved) => localStorage.setItem(KEY, JSON.stringify(saved))

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function hashPin(pin: string, salt: string): Promise<string> {
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(pin), 'PBKDF2', false, ['deriveBits'])
  return toHex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: ITERATIONS }, key, 256)))
}

export const hasPin = () => read() !== null
export const disablePin = () => localStorage.removeItem(KEY)
export async function enablePin(pin: string) {
  const userId = getSession()!.userId
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
  write({ userId, salt, hash: await hashPin(pin, salt), failures: 0 })
}

/** Essais restants : null si le code est bon, 0 s'il faut se reconnecter. */
export async function checkPin(pin: string): Promise<number | null> {
  const saved = read()
  if (!saved) return null
  if (saved.failures >= MAX_FAILURES) return 0
  // Compté avant la vérification : recharger la page n'offre pas d'essai gratuit
  write({ ...saved, failures: saved.failures + 1 })
  if (await hashPin(pin, saved.salt) !== saved.hash) return MAX_FAILURES - saved.failures - 1
  write({ ...saved, failures: 0 })
  return null
}

/** Codes refusés : quatre fois le même chiffre, ou une suite (1234, 9876). */
export function isTooSimple(pin: string): boolean {
  const steps = new Set([...pin].slice(1).map((d, i) => Number(d) - Number(pin[i])))
  return steps.size === 1 && [0, 1, -1].includes([...steps][0]!)
}

/** Assez longtemps en arrière-plan pour redemander le code (horloge reculée : on verrouille). */
export const shouldLock = (since: number, now: number) => now - since >= TIMEOUT_MS || now < since
