import { useEffect, useRef, useState, type ReactNode } from 'react'
import { artFor } from '../art'
import { tintFor } from '../catalog'
import { Drawing } from '../Drawing'
import { Icon } from './icons'

/** Panneau qui monte du bas. `children` reçoit de quoi le fermer. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const close = () => dialog.current?.close()
  return (
    <dialog ref={dialog} className="sheet" aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) close() }}>
      <div className="inside">
        <button className="x" type="button" aria-label="Fermer" onClick={close}><Icon name="close" size={20} /></button>
        {children(close)}
      </div>
    </dialog>
  )
}

/** En-tête d'un écran ; `back` : l'écran s'ouvre par-dessus un autre. */
export const Header = ({ title, subtitle, back }: { title: string; subtitle?: string; back?: string }) => (
  <header className="head">
    {back !== undefined && <a className="square" href={back} aria-label="Retour"><Icon name="back" /></a>}
    <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
  </header>
)

export const Search = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <label className="find">
    <Icon name="search" size={20} />
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} autoComplete="off" />
  </label>
)

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: Record<T, string>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((o) => (
        <button key={o} type="button" aria-pressed={o === value} onClick={() => onChange(o)}>{options[o]}</button>
      ))}
    </div>
  )
}

export const Stepper = ({ name, value, max, min = 1, onChange }: { name: string; value: number; max: number; min?: number; onChange: (n: number) => void }) => (
  <div className="step">
    <button type="button" aria-label={value === 1 && min === 0 ? `Retirer ${name}` : `Un ${name} de moins`} disabled={value <= min} onClick={() => onChange(value - 1)}>
      <Icon name={value === 1 && min === 0 ? 'trash' : 'minus'} size={20} />
    </button>
    <input
      inputMode="numeric" aria-label={`Quantité : ${name}`} value={value || ''} onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(Math.min(max, Number(e.target.value.replace(/\D/g, '')) || 0))}
      onBlur={() => { if (value < 1) onChange(1) }}
    />
    <button type="button" aria-label={`Un ${name} de plus`} disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" size={20} /></button>
  </div>
)

/** Dessin de l'article, le même que sur le site vitrine. */
export function ProductArt({ name, category }: { name: string; category: string }) {
  const art = artFor(name, category)
  return <span className="art" style={{ background: tintFor(art).bg }}><Drawing art={art} /></span>
}

const PAGE = 60
/** Longues listes : le début d'abord, la suite à la demande. `key` : revient au début quand la recherche change. */
export function useMore<T>(list: T[], key: string): [T[], ReactNode] {
  const [shown, setShown] = useState({ key, n: PAGE })
  const n = shown.key === key ? shown.n : PAGE
  const rest = list.length - n
  return [list.slice(0, n), rest > 0 && <button className="quiet" type="button" onClick={() => setShown({ key, n: n + PAGE })}>Afficher plus ({rest})</button>]
}
