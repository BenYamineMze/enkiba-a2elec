import { useId, useMemo, useRef, useState } from 'react'
import type { Product } from './api'
import { artFor } from './art'
import { tintFor } from './catalog'
import { formatPrice } from './format'
import { houseProjects, readHouse } from './projects'
import { HousePlan } from './HousePlan'
import { proposed, type Need } from './needs'
import { Picture } from './Picture'

/** `house` : réglage de la boutique, tel que la base le donne. */
interface HouseProps { house: unknown; products: Product[]; onAdd: (ids: string[]) => void; onList: () => void }

/** « Que voulez-vous installer ? » : on touche un point, la pièce s'allume et montre quoi prendre. */
export function House({ house, products, onAdd, onList }: HouseProps) {
  const list = useMemo(() => houseProjects(readHouse(house), products), [house, products])
  const [picked, setPicked] = useState('')
  const tabs = useRef<HTMLDivElement>(null)
  const project = list.find((p) => p.id === picked) ?? list[0]
  if (!project) return null

  const pick = (id: string) => {
    setPicked(id)
    // Sur téléphone, les boutons défilent : garder le bon à l'écran, sans bouger la page
    const bar = tabs.current, tab = bar?.children[list.findIndex((p) => p.id === id)] as HTMLElement | undefined
    if (bar && tab) bar.scrollTo({ left: tab.offsetLeft - bar.offsetLeft - 60, behavior: 'smooth' })
  }
  return (
    <section id="maison" className="wrap">
      <div className="head"><div><h2>Que voulez-vous installer&nbsp;?</h2><p className="lead">Touchez un point, et voyez quoi prendre au magasin.</p></div></div>
      <div className="maison">
        <div className="view">
          <HousePlan list={list} picked={project} onPick={pick} />
          <div className="tabs" ref={tabs}>
            {list.map((p) => <button key={p.id} type="button" aria-pressed={p.id === project.id} onClick={() => pick(p.id)}>{p.chip}</button>)}
          </div>
        </div>
        <div className="side">
          <h3 aria-live="polite">{project.title}</h3>
          <p>{project.text}</p>
          <Needs key={project.id} needs={project.needs} onAdd={onAdd} onList={onList} />
        </div>
      </div>
    </section>
  )
}

function Needs({ needs, onAdd, onList }: { needs: Need[]; onAdd: (ids: string[]) => void; onList: () => void }) {
  const [chosen, setChosen] = useState(() => needs.map(proposed))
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
    <ul>{needs.map((need, i) => <Row key={i} need={need} product={chosen[i]!} on={!off.includes(i)} onTake={(id) => take(i, id)} onToggle={() => toggle(i)} />)}</ul>
    <button className="btn" type="button" disabled={!taken.length} onClick={() => { if (added) onList(); else { onAdd(taken.map((p) => p.id)); setAdded(true) } }}>
      {added ? 'Ajouté. Voir ma liste' : taken.length > 1 ? `Ajouter ces ${taken.length} articles à ma liste` : taken.length ? 'Ajouter cet article à ma liste' : 'Choisissez un article'}
    </button>
    <p className="note">Prix en KMF. À confirmer avec un électricien.</p>
  </>
}

interface RowProps { need: Need; product: Product; on: boolean; onTake: (id: string) => void; onToggle: () => void }

function Row({ need, product, on, onTake, onToggle }: RowProps) {
  const id = useId()
  // « La prise », un seul article : dire lequel
  const only = need.options.length === 1 && product.name.trim() !== need.name ? product.name : ''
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
        {only && <small>{only}</small>}
        {(product.available === false || product.description) && <small>{product.available === false ? 'En rupture' : product.description}</small>}
      </div>
      <strong>{formatPrice(product.price)}</strong>
      <input id={id} type="checkbox" checked={on} onChange={onToggle} />
    </li>
  )
}
