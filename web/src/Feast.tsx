import { useMemo, useState } from 'react'
import type { Product } from './api'
import { artFor } from './art'
import { packKey, tintFor } from './catalog'
import { feastFor, feastProducts, GUESTS } from './party'
import { formatPrice } from './format'
import { cartons } from './packs'
import { Picture } from './Picture'

/** « Préparer une fête » : on choisit le nombre d'invités, la liste suit. */
export function Feast({ products, change, onList }: { products: Product[]; change: (id: string, delta: number) => void; onList: () => void }) {
  const list = useMemo(() => feastProducts(products), [products])
  const [guests, setGuests] = useState(GUESTS.start)
  const [off, setOff] = useState<string[]>([])
  const [added, setAdded] = useState(false)
  if (!list.length) return null
  const servings = feastFor(list, guests)
  const taken = servings.filter((s) => !off.includes(s.product.id))
  const add = () => {
    if (added) return onList()
    for (const { product: { id }, packs, pieces } of taken) {
      if (packs) change(packKey(id), packs)
      if (pieces) change(id, pieces)
    }
    setAdded(true)
  }
  return (
    <section id="fete" className="wrap">
      <div className="feast">
        <div className="l">
          <h2>Préparer une fête</h2>
          <p className="lead">Combien serez-vous&nbsp;? La liste se calcule toute seule.</p>
          <label className="guests"><output>{guests}</output> invités
            <input type="range" min={GUESTS.min} max={GUESTS.max} step={GUESTS.step} value={guests} onChange={(e) => { setGuests(Number(e.target.value)); setAdded(false) }} />
          </label>
        </div>
        <div className="side">
          <ul>{servings.map(({ product: p, packs, pieces, total }) => {
            const on = !off.includes(p.id), art = artFor(p.name, p.category, 'food')
            const amount = [...(packs ? [cartons(packs, p.pack!.size)] : []), ...(pieces ? [`${pieces} pièce${pieces > 1 ? 's' : ''}`] : [])].join(' et ')
            return (
              <li key={p.id} className={on ? undefined : 'off'}>
                <span className="pic" style={{ background: tintFor(art).bg }}><Picture image={p.image} art={art} /></span>
                <div><label htmlFor={`fete-${p.id}`}>{p.name}</label><small>{amount}</small></div>
                <strong>{formatPrice(total)}</strong>
                <input id={`fete-${p.id}`} type="checkbox" checked={on} onChange={() => { setOff(on ? [...off, p.id] : off.filter((id) => id !== p.id)); setAdded(false) }} />
              </li>
            )
          })}</ul>
          <p className="sum">Total<strong>{formatPrice(taken.reduce((n, s) => n + s.total, 0))}&nbsp;KMF</strong></p>
          <button className="btn" type="button" disabled={!taken.length} onClick={add}>{added ? 'Ajouté. Voir ma liste' : taken.length ? 'Ajouter à ma liste' : 'Choisissez un article'}</button>
          <p className="note">Quantités conseillées par le magasin, à ajuster selon votre repas.</p>
        </div>
      </div>
    </section>
  )
}
