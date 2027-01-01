import { deleteAccountData } from './db'
import { authRequest, HttpError, NetworkError, request, select } from './http'
import { SHOP_INFO, type Membership, type Role, type ShopInfo } from './model'
import { UserError } from './rules'
import { getSession, patchSession, setSession, type Tokens } from './session'

const SUSPENDED = "Cette boutique est suspendue. Contactez l'administrateur d'Enkiba."

/** Boutiques accessibles : une boutique suspendue ou supprimée n'est pas renvoyée. */
export async function fetchMemberships(userId: string, tokens?: Tokens): Promise<Membership[]> {
  const rows = await select<{ shop_id: string; role: Role }>('shop_members', { user_id: `eq.${userId}`, select: 'shop_id,role' }, tokens)
  if (rows.length === 0) throw new UserError('Compte non rattaché à une boutique')
  const shops = await select<ShopInfo>('shops', {
    id: `in.(${rows.map((r) => r.shop_id).join(',')})`,
    deleted_at: 'is.null', suspended_at: 'is.null',
    select: SHOP_INFO, order: 'name.asc',
  }, tokens)
  return shops.map((shop) => ({ shop, role: rows.find((r) => r.shop_id === shop.id)!.role }))
}

/** Même déroulé que l'app Android : jetons → profil actif → boutique et rôle (jamais les métadonnées du compte). */
export async function login(email: string, password: string): Promise<Membership[]> {
  try {
    const auth = await authRequest('token?grant_type=password', { email: email.trim(), password })
    const tokens = { access: auth.access_token, refresh: auth.refresh_token }
    const [profile] = await select<{ username: string; lastname: string; email: string | null; active: boolean }>(
      'profiles', { id: `eq.${auth.user.id}`, select: 'username,lastname,email,active' }, tokens)
    if (!profile) throw new UserError('Profil introuvable')
    if (!profile.active) throw new UserError('Ce compte est désactivé')
    const memberships = await fetchMemberships(auth.user.id, tokens)
    if (memberships.length === 0) throw new UserError(SUSPENDED)
    setSession({
      tokens, userId: auth.user.id, email: profile.email ?? email.trim(),
      firstName: profile.username, lastName: profile.lastname,
      shop: null, role: 'seller', shopCount: memberships.length,
    })
    if (memberships.length === 1) openShop(memberships[0]!)
    return memberships
  } catch (e) {
    if (e instanceof UserError) throw e
    if (e instanceof NetworkError) throw new UserError('Pas de connexion internet. Elle est nécessaire pour se connecter.')
    if (e instanceof HttpError && e.status === 400) throw new UserError('E-mail ou mot de passe incorrect')
    if (e instanceof HttpError && e.status === 429) throw new UserError('Trop de tentatives. Réessayez dans quelques minutes.')
    throw new UserError('Connexion impossible pour le moment. Réessayez.')
  }
}

export const openShop = ({ shop, role }: Membership) => patchSession({ shop, role })

/** Déconnexion : les données quittent l'appareil (sauf ce qui reste à envoyer), la session du serveur est fermée. */
export async function logout() {
  const session = getSession()
  if (!session) return
  // Sans réseau, le serveur garde la session jusqu'à son expiration ; l'appareil, lui, l'oublie
  await request('auth/v1/logout?scope=local', { method: 'POST' }).catch(() => undefined)
  setSession(null)
  await deleteAccountData(session.userId).catch(() => undefined)
}
