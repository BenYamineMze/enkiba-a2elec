import { useMemo, useState } from 'react'
import type { Product } from './api'
import { artFor } from './art'
import { formatPrice } from './format'
import { Icon } from './Icon'
import { outfitParts } from './outfits'
import { Picture } from './Picture'

/** « Composez une tenue » : un haut, un bas, et le prix des deux. */
export function Outfit({ products, onAdd, onList }: { products: Product[]; onAdd: (ids: string[]) => void; onList: () => void }) {
  const parts = useMemo(() => outfitParts(products), [products])
  const [at, setAt] = useState([0, 0])
  const [added, setAdded] = useState(false)
  if (!parts) return null
  const chosen = parts.map((list, i) => list[at[i]! % list.length]!)
  const move = (part: number, step: number) => {
    setAt(at.map((n, i) => (i === part ? (n + step + parts[i]!.length) % parts[i]!.length : n)))
    setAdded(false)
  }
  return (
    <section id="tenue" className="wrap">
      <div className="outfit">
        <div className="head"><div><h2>Composez une tenue</h2><p className="lead">Changez le haut ou le bas, et voyez le prix des deux.</p></div></div>
        <div className="looks">
          {chosen.map((p, i) => (
            <div key={i} className="look">
              <button type="button" aria-label={i ? 'Bas précédent' : 'Haut précédent'} disabled={parts[i]!.length < 2} onClick={() => move(i, -1)}><Icon name="arrow" /></button>
              <div className="pic"><Picture image={p.image} art={artFor(p.name, p.category, 'clothing')} /></div>
              <button type="button" aria-label={i ? 'Bas suivant' : 'Haut suivant'} disabled={parts[i]!.length < 2} onClick={() => move(i, 1)}><Icon name="arrow" /></button>
            </div>
          ))}
        </div>
        <div className="sumup">
          <ul aria-live="polite">{chosen.map((p) => <li key={p.id}>{p.name}<span>{formatPrice(p.price)}</span></li>)}</ul>
          <p className="price">{formatPrice(chosen.reduce((n, p) => n + p.price, 0))}<small>KMF</small></p>
          <button className="btn" type="button" onClick={() => { if (added) onList(); else { onAdd(chosen.map((p) => p.id)); setAdded(true) } }}>{added ? 'Ajoutée. Voir ma liste' : 'Ajouter cette tenue à ma liste'}</button>
        </div>
      </div>
    </section>
  )
}
