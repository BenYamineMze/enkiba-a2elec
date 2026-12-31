import { whatsappNumber } from '../format'
import { HttpError, NetworkError } from './http'

// Règles de saisie et messages d'erreur, les mêmes que dans l'app Android.

/** Message à montrer tel quel à l'utilisateur. */
export class UserError extends Error {}

export const MIN_PASSWORD = 8
export const MAX_NAME = 50

export const isEmail = (text: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text.trim())
/** Téléphone : chiffres, espaces, « + » et « - » seulement. */
export const cleanPhone = (text: string) => text.replace(/[^\d +-]/g, '').slice(0, 20)

export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return `Le mot de passe doit faire au moins ${MIN_PASSWORD} caractères`
  return password === confirm ? null : 'Les deux mots de passe sont différents'
}

/** Code reçu par e-mail : 6 à 8 chiffres selon le réglage du projet. */
export function parseCode(text: string): string | null {
  const digits = text.replace(/\D/g, '')
  return digits.length >= 6 && digits.length <= 8 ? digits : null
}

export interface ShopForm { name: string; address: string; phone: string; email: string }
export function shopProblem(f: ShopForm): string | null {
  if (!f.name.trim()) return 'Le nom de la boutique est obligatoire'
  if (f.email.trim() && !isEmail(f.email)) return 'Adresse e-mail invalide'
  return null
}

export interface MemberForm { firstName: string; lastName: string; phone: string; email: string; password: string }
/** `isNew` : e-mail et mot de passe obligatoires ; sinon le mot de passe vide garde l'actuel. */
export function memberProblem(f: MemberForm, isNew: boolean): string | null {
  if (!f.firstName.trim() || !f.lastName.trim() || !f.phone.trim()) return 'Prénom, nom et téléphone sont obligatoires'
  if (isNew && !isEmail(f.email)) return 'Adresse e-mail invalide'
  if ((isNew || f.password) && f.password.length < MIN_PASSWORD) return `Le mot de passe doit faire au moins ${MIN_PASSWORD} caractères`
  return null
}

/** Les listes des clients arrivent sur ce numéro : conseil s'il manque ou n'est pas reconnu. */
export function phoneAdvice(phone: string | null): string | null {
  if (!phone?.trim()) return 'Ajoutez un téléphone dans « Ma boutique » pour recevoir les listes des clients sur WhatsApp.'
  if (!whatsappNumber(phone)) return "Le téléphone de la boutique n'est pas reconnu par WhatsApp. Ajoutez l'indicatif, par exemple +269."
  return null
}

function fields(body: string): Record<string, string> {
  try {
    const json = JSON.parse(body) as Record<string, unknown> | null
    return Object.fromEntries(Object.entries(json ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string'))
  } catch { return {} }
}

/** Erreurs de Supabase Auth : code par e-mail et changement de mot de passe. */
export function authMessage(status: number, body: string): string {
  const json = fields(body)
  const code = json.error_code
  const msg = (json.msg ?? json.message ?? json.error_description ?? '').toLowerCase()
  if (status === 429 || code === 'over_email_send_rate_limit' || msg.includes('rate limit')) return 'Trop de demandes : réessayez dans quelques minutes'
  if (code === 'otp_expired' || msg.includes('expired') || (msg.includes('invalid') && msg.includes('token'))) return 'Code incorrect ou expiré : demandez-en un nouveau'
  if (code === 'same_password' || msg.includes('different from the old')) return "Choisissez un mot de passe différent de l'ancien"
  if (code === 'weak_password' || msg.includes('password should')) return 'Mot de passe trop faible : allongez-le ou mélangez lettres et chiffres'
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'Mot de passe actuel incorrect'
  return `Le serveur a refusé l'opération (code ${status})`
}

const KNOWN: Record<string, string> = {
  last_admin: 'La boutique doit garder au moins un admin actif',
  not_a_member: 'Ce membre ne fait plus partie de la boutique',
  shop_suspended: 'Cette boutique est suspendue',
  shop_failed: "La boutique n'a pas pu être créée",
  invalid_input: 'Informations invalides',
  already_closed: 'Cette période est déjà clôturée : choisissez une date plus récente',
  future_date: 'La date de clôture doit être passée',
  not_last: 'Seule la dernière clôture peut être rouverte',
  not_found: 'Cette clôture a déjà été rouverte',
  'Inventaire clos ou introuvable': 'Cet inventaire a déjà été clos sur un autre appareil',
}

/** Erreurs de la base et des fonctions (équipe, boutiques). */
export function serverMessage(status: number, body: string): string {
  const { error = '', detail = '', message = '' } = fields(body)
  if (error === 'create_failed' && /already|registered|exists/i.test(detail)) return 'Cette adresse e-mail est déjà utilisée'
  const known = KNOWN[error] ?? KNOWN[message]
  if (known) return known
  if (status === 403) return "Votre compte n'a pas le droit de faire cette action"
  if (status === 401) return 'Session expirée : reconnectez-vous'
  return `Le serveur a refusé l'opération (code ${status})`
}

export function messageOf(e: unknown): string {
  if (e instanceof UserError) return e.message
  if (e instanceof NetworkError) return navigator.onLine ? 'Le serveur ne répond pas : réessayez' : 'Une connexion internet est nécessaire'
  if (e instanceof HttpError) return serverMessage(e.status, e.message)
  return "L'opération a échoué : réessayez"
}
