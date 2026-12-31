import { UserError } from './rules'

// Annonces du site vitrine : messages courts, avec un dernier jour facultatif.

export interface Announcement { text: string; until: string | null }
export const MAX_NEWS = 5
export const MAX_TEXT = 80

/** Prêtes à enregistrer : sans les lignes vides, texte sur une seule ligne. */
export function cleanNews(list: Announcement[]): Announcement[] {
  const news = list.map((a) => ({ text: a.text.replace(/\s+/g, ' ').trim(), until: a.until || null })).filter((a) => a.text)
  if (news.length > MAX_NEWS) throw new UserError(`${MAX_NEWS} annonces au plus`)
  if (news.some((a) => a.text.length > MAX_TEXT)) throw new UserError(`Annonce trop longue : ${MAX_TEXT} caractères au plus`)
  return news
}

/** `today` : AAAA-MM-JJ. Le dernier jour est compris. */
export const isOver = (a: Announcement, today: string) => a.until !== null && a.until !== '' && a.until < today
