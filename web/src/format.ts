/** Sans accents ni majuscules, pour chercher et reconnaître les articles. */
export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** 125000 → « 125 000 » (franc comorien : pas de centimes). */
export const formatPrice = (n: number) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')

const SMALL_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'en', 'au', 'aux', 'a', 'à'])

/** « A2elec » → « A2 », « Quincaillerie du Port » → « QP » (même règle que les PDF de l'app). */
export function initials(name: string): string {
  const all = name.trim().split(/[\s\-_'’]+/).filter(Boolean)
  const kept = all.filter((w) => !SMALL_WORDS.has(w.toLowerCase()))
  const words = kept.length ? kept : all
  if (words.length === 1) return (words[0]!.match(/[\p{L}\p{N}]/gu) ?? ['?']).slice(0, 2).join('').toUpperCase()
  return words.slice(0, 2).map((w) => [...w][0]!.toUpperCase()).join('') || '?'
}

/**
 * Numéro au format WhatsApp, ou null s'il est ambigu : mieux vaut laisser choisir le contact
 * que d'ouvrir la conversation d'un inconnu (même règle que WhatsAppShare dans l'app).
 */
export function whatsappNumber(raw: string): string | null {
  const text = raw.trim()
  const digits = text.replace(/\D/g, '')
  const full = text.startsWith('+') ? digits
    : digits.startsWith('00') ? digits.slice(2)
    : digits.length === 7 ? `269${digits}`
    : digits.length === 10 && digits.startsWith('269') ? digits
    : ''
  return full.length >= 8 && full.length <= 15 ? full : null
}

export const whatsappLink = (phone: string, message: string) =>
  `https://wa.me/${whatsappNumber(phone) ?? ''}?text=${encodeURIComponent(message)}`

export interface Place { lat: number; lng: number }
/** Trajet dans Google Maps jusqu'à la position du magasin, sinon jusqu'à l'adresse écrite. */
export function directionsLink({ address, location }: { address: string | null; location?: Place | null }): string | null {
  const to = location ? `${location.lat},${location.lng}` : (address ?? '').trim().replace(/\s*\n\s*/g, ', ')
  return to ? `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: to })}` : null
}
