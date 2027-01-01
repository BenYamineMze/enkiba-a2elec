import type { Place } from '../format'
import type { Trade } from '../trades'
import { patchRow, only } from './account'
import type { Announcement } from './announcements'
import type { Socials } from './socials'
import { download, HttpError, NetworkError, request, select, upload } from './http'
import { SHOP_INFO, type Product, type Role, type ShopInfo } from './model'
import { memberProblem, shopProblem, UserError, type MemberForm, type ShopForm } from './rules'

// Réglages de la boutique, équipe et boutiques de la plateforme. Le serveur vérifie lui-même les droits.

const post = <T>(path: string, body: object) => request<T>(path, { method: 'POST', body: JSON.stringify(body) })
const rpc = <T>(name: string, body: object = {}) => post<T>(`rest/v1/rpc/${name}`, body)
const check = (problem: string | null) => { if (problem) throw new UserError(problem) }

const shopFields = (f: ShopForm) => ({ name: f.name.trim(), address: f.address.trim(), phone: f.phone.trim(), email: f.email.trim() })
export const shopForm = (s: Omit<ShopInfo, 'id'>): ShopForm => ({ name: s.name, address: s.address ?? '', phone: s.phone ?? '', email: s.email ?? '' })

/** `trade` : réservé au super-admin. */
export async function saveShop(shopId: string, form: ShopForm, trade?: Trade): Promise<ShopInfo> {
  check(shopProblem(form))
  return patchRow<ShopInfo>('shops', { id: `eq.${shopId}`, select: SHOP_INFO }, { ...shopFields(form), ...(trade && { trade }) })
}

// --- Site vitrine

export interface Storefront {
  slug: string
  phone: string | null
  storefront_online: boolean
  storefront_title: string | null
  opening_hours: string | null
  storefront_show_stock: boolean
  geo_lat: number | null
  geo_lng: number | null
  announcements: Announcement[]
  social_tiktok: string | null
  social_facebook: string | null
  social_instagram: string | null
}
const STOREFRONT = 'slug,phone,storefront_online,storefront_title,opening_hours,storefront_show_stock,geo_lat,geo_lng,announcements,social_tiktok,social_facebook,social_instagram'

export const loadStorefront = async (shopId: string) => only(await select<Storefront>('shops', { id: `eq.${shopId}`, select: STOREFRONT }))
export const saveStorefront = (shopId: string, form: { online: boolean; title: string; hours: string; showStock: boolean; place: Place | null; news: Announcement[]; socials: { [N in keyof Socials]: string | null } }) =>
  patchRow<Storefront>('shops', { id: `eq.${shopId}`, select: STOREFRONT }, {
    storefront_online: form.online, storefront_title: form.title.trim(), opening_hours: form.hours.trim(), storefront_show_stock: form.showStock,
    geo_lat: form.place?.lat ?? null, geo_lng: form.place?.lng ?? null, announcements: form.news,
    social_tiktok: form.socials.tiktok, social_facebook: form.socials.facebook, social_instagram: form.socials.instagram,
  })

/** Article sur le site ; null si la boutique n'est pas en ligne. */
export async function loadVisibility(productId: string): Promise<boolean | null> {
  const row = only(await select<{ storefront_visible: boolean; shops: { storefront_online: boolean } | null }>('products', { id: `eq.${productId}`, select: 'storefront_visible,shops(storefront_online)' }))
  return row.shops?.storefront_online ? row.storefront_visible : null
}
export const setVisibility = (productId: string, visible: boolean) =>
  patchRow('products', { id: `eq.${productId}`, select: 'id' }, { storefront_visible: visible })

// --- Photo d'un article

const removePhoto = (path: string) => request(`storage/v1/object/products/${path}`, { method: 'DELETE' }).catch(() => undefined)

/** Remplace la photo ; null la retire. L'ancienne est effacée du serveur : une seule photo par article. */
export async function savePhoto(shopId: string, product: Pick<Product, 'id' | 'image'>, photo: Blob | null): Promise<void> {
  const image = photo && `${shopId}/${crypto.randomUUID()}.${photo.type === 'image/webp' ? 'webp' : 'jpg'}`
  // Nom jamais réutilisé : les navigateurs peuvent garder le fichier un an
  if (image) await upload(`products/${image}`, photo, { 'Cache-Control': 'max-age=31536000' })
  try {
    await patchRow('products', { id: `eq.${product.id}`, select: 'id' }, { image })
  } catch (e) {
    // Réponse perdue : l'article porte peut-être déjà la nouvelle photo, on la laisse
    if (image && !(e instanceof NetworkError)) await removePhoto(image)
    throw e
  }
  if (product.image) await removePhoto(product.image)
}

// --- Inventaire (la validation corrige le stock sur le serveur)

export const validateInventory = (sessionId: string) => rpc<number>('validate_inventory', { p_session: sessionId })
export const cancelInventory = (sessionId: string) => rpc('cancel_inventory', { p_session: sessionId })

// --- Clôture de période

export interface Closing { id: string; closed_until: string; sales_count: number; created_at: string; reopened_at: string | null }
const closingPath = (shopId: string, id: string, ext: string) => `closings/${shopId}/${id}.${ext}`

export const loadClosings = (shopId: string) =>
  select<Closing>('period_closings', { shop_id: `eq.${shopId}`, select: 'id,closed_until,sales_count,created_at,reopened_at', order: 'closed_until.desc,created_at.desc' })
export const uploadClosing = (shopId: string, id: string, ext: 'xlsx' | 'pdf', file: Blob) => upload(closingPath(shopId, id, ext), file)
export async function downloadClosing(shopId: string, id: string, ext: 'xlsx' | 'pdf'): Promise<Blob> {
  try { return await download(closingPath(shopId, id, ext)) } catch (e) {
    throw e instanceof HttpError && [400, 404].includes(e.status) ? new UserError('Fichier introuvable sur le serveur') : e
  }
}
/** `until` : fin exclue. Les ventes d'avant sont archivées. */
export const closePeriod = (id: string, shopId: string, until: Date) => rpc<number>('close_period', { p_id: id, p_shop: shopId, p_until: until.toISOString() })
export const reopenPeriod = (id: string) => rpc('reopen_period', { p_id: id })

// --- Équipe

export interface Member { id: string; firstName: string; lastName: string; phone: string; email: string; role: Role; active: boolean }
interface ProfileRow { username: string | null; lastname: string | null; telephone: string | null; email: string | null; active: boolean }
export interface MemberRow { user_id: string; role: Role; profiles: ProfileRow | null }

export const memberName = (m: Member) => `${m.firstName} ${m.lastName}`.trim() || m.email

/** Admins d'abord, puis actifs, puis ordre alphabétique. */
export const sortMembers = (members: Member[]) => [...members].sort((a, b) =>
  Number(b.role === 'admin') - Number(a.role === 'admin') || Number(b.active) - Number(a.active) || memberName(a).localeCompare(memberName(b), 'fr'))

const toMember = (id: string, role: Role, p: ProfileRow): Member =>
  ({ id, role, firstName: p.username ?? '', lastName: p.lastname ?? '', phone: p.telephone ?? '', email: p.email ?? '', active: p.active })

export async function loadTeam(shopId: string): Promise<Member[]> {
  const rows = await select<MemberRow>('shop_members', { shop_id: `eq.${shopId}`, select: 'user_id,role,profiles(username,lastname,telephone,email,active)' })
  return sortMembers(rows.flatMap((r) => (r.profiles ? [toMember(r.user_id, r.role, r.profiles)] : [])))
}

const person = (f: MemberForm) => ({ username: f.firstName.trim(), lastname: f.lastName.trim(), telephone: f.phone.trim() })

export async function createMember(shopId: string, form: MemberForm, role: Role) {
  check(memberProblem(form, true))
  await post('functions/v1/create-seller', { shop_id: shopId, email: form.email.trim(), password: form.password, ...person(form), role })
}
export async function updateMember(shopId: string, userId: string, form: MemberForm) {
  check(memberProblem(form, false))
  await post('functions/v1/update-seller', { shop_id: shopId, user_id: userId, ...person(form), ...(form.password && { password: form.password }) })
}
export const setActive = (shopId: string, userId: string, active: boolean) => post('functions/v1/set-seller-status', { shop_id: shopId, user_id: userId, active })
export const setRole = (shopId: string, userId: string, role: Role) => rpc('set_member_role', { p_shop: shopId, p_user: userId, p_role: role })

// --- Toutes les boutiques (super-admin)

export interface ShopOverview extends Omit<ShopInfo, 'id'> {
  shop_id: string
  suspended_at: string | null
  members: number
  admins: number
  products: number
  sales_month: number
  revenue_month: number
  last_sale_at: string | null
}

export const isSuperAdmin = async (userId: string) => (await select('platform_admins', { user_id: `eq.${userId}`, select: 'user_id' })).length > 0
export const loadShops = () => rpc<ShopOverview[]>('shop_overview')

export async function loadShop(shopId: string) {
  const [shops, rows] = await Promise.all([loadShops(), rpc<(ProfileRow & { user_id: string; role: Role })[]>('shop_members_overview', { p_shop: shopId })])
  const shop = shops.find((s) => s.shop_id === shopId)
  if (!shop) throw new UserError('Boutique introuvable')
  return { shop, members: sortMembers(rows.map((r) => toMember(r.user_id, r.role, r))) }
}

export const suspendShop = (shopId: string, suspended: boolean) =>
  patchRow<ShopInfo>('shops', { id: `eq.${shopId}`, select: 'id' }, { suspended_at: suspended ? new Date().toISOString() : null })
export const joinShop = (shopId: string) => rpc('join_shop_as_admin', { p_shop: shopId })

export async function createShop(shop: ShopForm, trade: Trade, admin: MemberForm) {
  check(shopProblem(shop))
  const problem = memberProblem(admin, true)
  check(problem && `Administrateur : ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`)
  const { username, lastname, telephone } = person(admin)
  await post('functions/v1/create-shop', {
    ...shopFields(shop), trade, admin_email: admin.email.trim(), admin_password: admin.password,
    admin_username: username, admin_lastname: lastname, admin_telephone: telephone,
  })
}
