import { useState } from 'react'
import type { Art } from './art'
import { supabase } from './config'
import { Drawing } from './Drawing'

export const photoUrl = (path: string) => `${supabase.url}/storage/v1/object/public/products/${path}`

/** Photo de l'article s'il en a une ; sinon, ou si elle ne se charge pas, son dessin. */
export function Picture({ image, art }: { image: string | null | undefined; art: Art }) {
  const [failed, setFailed] = useState('')
  if (!image || failed === image) return <Drawing art={art} />
  // Le nom est écrit à côté : inutile de le répéter. `crossOrigin` : gardée hors ligne par l'app de l'équipe
  return <img src={photoUrl(image)} alt="" width={480} height={480} loading="lazy" decoding="async" crossOrigin="anonymous" onError={() => setFailed(image)} />
}
