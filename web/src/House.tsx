import { useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Product } from './api'
import { artFor } from './art'
import { tintFor } from './catalog'
import { formatPrice } from './format'
import { HouseDrawing } from './HouseDrawing'
import { Picture } from './Picture'
import { cheapest, rooms, type Need, type RoomId } from './rooms'

/** Objet à toucher dans chaque pièce, en pour cent du dessin. */
const SPOT: Record<RoomId, [number, number]> = { salon: [24.6, 71.5], chambre: [43.8, 52.4], bureau: [55.2, 54.6], cuisine: [55.3, 76.5], entree: [77.5, 74.5] }

interface HouseProps { products: Product[]; onAdd: (ids: string[]) => void; onList: () => void }

/** « Que voulez-vous installer ? » : on touche une pièce, elle s'allume et montre quoi prendre. */
export function House({ products, onAdd, onList }: HouseProps) {
  const list = useMemo(() => rooms(products), [products])
  const [picked, setPicked] = useState<RoomId>('salon')
  const tabs = useRef<HTMLDivElement>(null)
  const room = list.find((r) => r.id === picked) ?? list[0]
  if (!room) return null

  const pick = (id: RoomId) => {
    setPicked(id)
    // Sur téléphone, les boutons défilent : garder le bon à l'écran, sans bouger la page
    const bar = tabs.current, tab = bar?.children[list.findIndex((r) => r.id === id)] as HTMLElement | undefined
    if (bar && tab) bar.scrollTo({ left: tab.offsetLeft - bar.offsetLeft - 60, behavior: 'smooth' })
  }
  return (
    <section id="maison" className="wrap">
      <div className="head"><div><h2>Que voulez-vous installer&nbsp;?</h2><p className="lead">Touchez une pièce, et voyez quoi prendre au magasin.</p></div></div>
      <div className="maison">
        <div className="view">
          <div className="plan">
            <HouseDrawing lit={room.id} ready={list.map((r) => r.id)} onPick={pick} />
            {/* Les mêmes choix que les boutons du dessous, eux seuls au clavier */}
            {list.map((r) => (
              <button key={r.id} type="button" className={r.id === room.id ? 'spot on' : 'spot'} tabIndex={-1} aria-hidden="true" onClick={() => pick(r.id)}
                style={{ left: `${SPOT[r.id][0]}%`, top: `${SPOT[r.id][1]}%` } as CSSProperties} />
            ))}
          </div>
          <div className="tabs" ref={tabs}>
            {list.map((r) => <button key={r.id} type="button" aria-pressed={r.id === room.id} onClick={() => pick(r.id)}>{r.chip}</button>)}
          </div>
        </div>
        <div className="side">
          <h3 aria-live="polite">{room.title}</h3>
          <p>{room.text}</p>
          <Needs key={room.id} needs={room.needs} onAdd={onAdd} onList={onList} />
        </div>
      </div>
    </section>
  )
}

function Needs({ needs, onAdd, onList }: { needs: Need[]; onAdd: (ids: string[]) => void; onList: () => void }) {
  const [chosen, setChosen] = useState(() => needs.map(cheapest))
  const [off, setOff] = useState<number[]>(() => needs.flatMap((_, i) => (chosen[i]!.available === false ? [i] : [])))
  const [added, setAdded] = useState(false)
  const taken = chosen.filter((_, i) => !off.includes(i))

  const take = (i: number, id: string) => {
    setChosen(chosen.map((p, n) => (n === i ? needs[i]!.options.find((o) => o.product.id === id)!.product : p)))
    setOff(off.filter((n) => n !== i))
    setAdded(false)
  }
  const toggle = (i: number) => { setOff(off.includes(i) ? off.filter((n) => n !== i) : [...off, i]); setAdded(false) }
  return <>
    <ul>{needs.map((need, i) => <Row key={need.name} need={need} product={chosen[i]!} on={!off.includes(i)} onTake={(id) => take(i, id)} onToggle={() => toggle(i)} />)}</ul>
    <button className="btn" type="button" disabled={!taken.length} onClick={() => { if (added) onList(); else { onAdd(taken.map((p) => p.id)); setAdded(true) } }}>
      {added ? 'Ajouté. Voir ma liste' : taken.length > 1 ? `Ajouter ces ${taken.length} articles à ma liste` : taken.length ? 'Ajouter cet article à ma liste' : 'Choisissez un article'}
    </button>
    <p className="note">Prix en KMF. À confirmer avec un électricien.</p>
  </>
}

interface RowProps { need: Need; product: Product; on: boolean; onTake: (id: string) => void; onToggle: () => void }

function Row({ need, product, on, onTake, onToggle }: RowProps) {
  const id = useId()
  const art = artFor(product.name, product.category)
  return (
    <li className={on ? undefined : 'off'}>
      <label className="pic" htmlFor={id} style={{ background: tintFor(art).bg }}><Picture image={product.image} art={art} /></label>
      <div>
        <label htmlFor={id}>{need.name}</label>
        {need.options.length > 1 && (
          <select aria-label={`${need.name}, modèle`} value={product.id} onChange={(e) => onTake(e.target.value)}>
            {need.options.map((o) => <option key={o.product.id} value={o.product.id}>{o.label}</option>)}
          </select>
        )}
        {(product.available === false || product.description) && <small>{product.available === false ? 'En rupture' : product.description}</small>}
      </div>
      <strong>{formatPrice(product.price)}</strong>
      <input id={id} type="checkbox" checked={on} onChange={onToggle} />
    </li>
  )
}
