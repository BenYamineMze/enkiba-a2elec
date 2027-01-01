import type { Place } from '../format'
import { UserError } from './rules'

// Position du magasin : prise sur place avec le téléphone, ou collée depuis Google Maps.

const round = (n: number) => Math.round(n * 1e5) / 1e5
export const placeText = (p: Place | null) => (p ? `${p.lat}, ${p.lng}` : '')

/** « -11.70216, 43.25506 » ; vide : pas de position. */
export function parsePlace(text: string): Place | null {
  if (!text.trim()) return null
  const m = text.trim().match(/^\(?(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)\)?$/)
  const lat = Number(m?.[1]), lng = Number(m?.[2])
  if (!m || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new UserError('Position invalide. Exemple : -11.70216, 43.25506')
  return { lat: round(lat), lng: round(lng) }
}

/** Position de l'appareil, et sa précision en mètres. */
export const currentPlace = () => new Promise<{ place: Place; accuracy: number }>((done, fail) => {
  if (!navigator.geolocation) return fail(new UserError('Cet appareil ne donne pas sa position.'))
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => done({ place: { lat: round(coords.latitude), lng: round(coords.longitude) }, accuracy: Math.round(coords.accuracy) }),
    (e) => fail(new UserError(e.code === e.PERMISSION_DENIED
      ? "L'accès à la position est refusé. Autorisez-le dans les réglages du téléphone, ou collez la position."
      : "Position introuvable. Réessayez près d'une fenêtre ou dehors.")),
    { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
  )
})
