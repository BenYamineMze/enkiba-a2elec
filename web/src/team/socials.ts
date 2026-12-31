import { UserError } from './rules'

// Réseaux sociaux du site vitrine : un lien copié depuis l'application, ou le nom du compte.

export type Network = 'tiktok' | 'facebook' | 'instagram'
export type Socials = Record<Network, string>

export const NETWORKS: { key: Network; name: string; example: string }[] = [
  { key: 'tiktok', name: 'TikTok', example: '@maboutique' },
  { key: 'facebook', name: 'Facebook', example: 'facebook.com/maboutique' },
  { key: 'instagram', name: 'Instagram', example: '@maboutique' },
]

// Mêmes règles que la base (migration shop_socials)
const ALLOWED: Record<Network, RegExp> = {
  tiktok: /^https:\/\/(www|vm|vt)\.tiktok\.com\/[A-Za-z0-9@._/-]{1,100}$/,
  facebook: /^https:\/\/www\.facebook\.com\/(profile\.php\?id=[0-9]{1,20}|[A-Za-z0-9%._/-]{1,150})$/,
  instagram: /^https:\/\/www\.instagram\.com\/[A-Za-z0-9._/]{1,60}$/,
}

/** Lien complet et sans suivi publicitaire ; null si le champ est vide. */
export function parseSocial(network: Network, text: string): string | null {
  const typed = text.trim()
  if (!typed) return null
  const { name, example } = NETWORKS.find((n) => n.key === network)!
  const site = `${network}.com`
  const wrong = new UserError(`Lien ${name} invalide. Exemple : ${example}`)
  // Un nom de compte seul : « @maboutique » ou « maboutique »
  if (/^@?[A-Za-z0-9._-]+$/.test(typed) && !typed.toLowerCase().endsWith('.com')) {
    const link = `https://www.${site}/${network === 'tiktok' ? '@' : ''}${typed.replace(/^@/, '')}`
    if (!ALLOWED[network].test(link)) throw wrong
    return link
  }
  let url: URL
  try { url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`) } catch { throw wrong }
  const host = url.hostname
  if (host !== site && !host.endsWith(`.${site}`)) throw wrong
  // vm. et vt. : liens courts donnés par l'application TikTok
  const sub = network === 'tiktok' && /^v[mt]\./.test(host) ? host.slice(0, 2) : 'www'
  const id = network === 'facebook' && url.pathname === '/profile.php' ? url.searchParams.get('id') : null
  const link = `https://${sub}.${site}${url.pathname.replace(/\/+$/, '')}${id ? `?id=${id}` : ''}`
  if (!ALLOWED[network].test(link) || link.endsWith('.php')) throw wrong
  return link
}
