import { authRequest, HttpError, request, select } from './http'
import { authMessage, UserError } from './rules'
import { getSession, patchSession, type Tokens } from './session'

// Compte de l'utilisateur : tout passe par le serveur, donc avec une connexion.

export interface Profile { username: string; lastname: string; telephone: string | null }
const PROFILE = 'username,lastname,telephone'

/** Aucune ligne renvoyée : la base a refusé, ou la ligne n'existe plus. */
export function only<T>(rows: T[] | null): T {
  if (!rows?.[0]) throw new UserError('Le serveur a refusé la demande')
  return rows[0]
}

export const patchRow = async <T>(table: string, params: Record<string, string>, body: object) =>
  only(await request<T[]>(`rest/v1/${table}?${new URLSearchParams(params)}`, {
    method: 'PATCH', body: JSON.stringify(body), headers: { Prefer: 'return=representation' },
  }))

export const loadProfile = async (userId: string) => only(await select<Profile>('profiles', { id: `eq.${userId}`, select: PROFILE }))

export async function saveProfile(userId: string, form: { firstName: string; lastName: string; phone: string }) {
  if (!form.firstName.trim()) throw new UserError('Le prénom est obligatoire')
  const saved = await patchRow<Profile>('profiles', { id: `eq.${userId}`, select: PROFILE },
    { username: form.firstName.trim(), lastname: form.lastName.trim(), telephone: form.phone.trim() })
  patchSession({ firstName: saved.username, lastName: saved.lastname })
}

/** Traduit les refus de l'authentification ; les pannes de réseau passent telles quelles. */
async function auth<T>(job: Promise<T>): Promise<T> {
  try { return await job } catch (e) {
    throw e instanceof HttpError ? new UserError(authMessage(e.status, e.message)) : e
  }
}

const setPassword = (password: string, tokens: Tokens) =>
  auth(request('auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, tokens))

/** Même réponse si l'adresse est inconnue : on ne révèle pas les comptes. */
export const sendCode = (email: string) => auth(authRequest('recover', { email: email.trim() }))

/** Le code ouvre une session temporaire, qui ne sert qu'à enregistrer le mot de passe. */
export async function resetPassword(email: string, code: string, password: string) {
  const temporary = await auth(authRequest('verify', { type: 'recovery', email: email.trim(), token: code }))
  await setPassword(password, { access: temporary.access_token, refresh: temporary.refresh_token })
}

/** Vérifie d'abord le mot de passe actuel ; la session continue avec les jetons tout neufs. */
export async function changePassword(current: string, password: string) {
  const email = getSession()?.email
  if (!email) throw new UserError('Session terminée : reconnectez-vous')
  const fresh = await auth(authRequest('token?grant_type=password', { email, password: current }))
  const tokens = { access: fresh.access_token, refresh: fresh.refresh_token }
  patchSession({ tokens })
  await setPassword(password, tokens)
}
