import { supabase } from '../config'
import { getSession, patchSession, reloadSession, setSession, type Tokens } from './session'

/** Réponse d'erreur du serveur ; une panne de réseau lève NetworkError. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}
export class NetworkError extends Error {}

const TIMEOUT_MS = 30_000

async function send(path: string, init: RequestInit, token: string | null): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('apikey', supabase.key)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  try {
    return await fetch(`${supabase.url}/${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    throw new NetworkError('réseau indisponible')
  }
}

interface AuthResponse { access_token: string; refresh_token: string; user: { id: string; email?: string } }

/** Appels d'authentification : jamais de jeton, jamais de renouvellement. */
export async function authRequest(path: string, body: unknown): Promise<AuthResponse> {
  const res = await send(`auth/v1/${path}`, { method: 'POST', body: JSON.stringify(body) }, null)
  if (!res.ok) throw new HttpError(res.status, await res.text())
  return res.json() as Promise<AuthResponse>
}

/** Un seul renouvellement à la fois, tous onglets confondus : le jeton de renouvellement ne sert qu'une fois. */
async function refresh(rejected: string): Promise<string | null> {
  const run = async () => {
    const session = reloadSession()
    if (!session) return null
    if (session.tokens.access !== rejected) return session.tokens.access // déjà renouvelé ailleurs
    try {
      const auth = await authRequest('token?grant_type=refresh_token', { refresh_token: session.tokens.refresh })
      patchSession({ tokens: { access: auth.access_token, refresh: auth.refresh_token } })
      return auth.access_token
    } catch (e) {
      // Refusé : session terminée. Panne de réseau ou du serveur : on garde la session
      if (e instanceof HttpError && [400, 401, 403].includes(e.status)) { setSession(null); return null }
      throw e
    }
  }
  return navigator.locks ? navigator.locks.request('enkiba-refresh', run) : run()
}

async function call(path: string, init: RequestInit, tokens?: Tokens): Promise<Response> {
  const token = tokens?.access ?? getSession()?.tokens.access
  if (!token) throw new HttpError(401, 'aucune session')
  let res = await send(path, init, token)
  if (res.status === 401 && !tokens) {
    const fresh = await refresh(token)
    if (fresh) res = await send(path, init, fresh)
  }
  if (!res.ok) throw new HttpError(res.status, await res.text())
  return res
}

/** Appel à la base avec la session en cours, ou avec `tokens` pendant la connexion. */
export async function request<T>(path: string, init: RequestInit = {}, tokens?: Tokens): Promise<T> {
  const res = await call(path, init, tokens)
  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}

/** Fichiers rangés sur le serveur : plus lourds, donc plus de temps que les autres appels. */
const FILE_TIMEOUT_MS = 120_000
export const upload = (path: string, file: Blob, headers: Record<string, string> = {}) =>
  request<unknown>(`storage/v1/object/${path}`, { method: 'POST', body: file, headers: { ...headers, 'Content-Type': file.type }, signal: AbortSignal.timeout(FILE_TIMEOUT_MS) })
export const download = async (path: string) => (await call(`storage/v1/object/${path}`, { signal: AbortSignal.timeout(FILE_TIMEOUT_MS) })).blob()

export const select = <T>(table: string, params: Record<string, string>, tokens?: Tokens) =>
  request<T[]>(`rest/v1/${table}?${new URLSearchParams(params)}`, {}, tokens)
