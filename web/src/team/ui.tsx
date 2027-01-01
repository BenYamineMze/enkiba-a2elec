import { useCallback, useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { artFor } from '../art'
import { tintFor } from '../catalog'
import { Picture } from '../Picture'
import { readTrade } from '../trades'
import { Icon } from './icons'
import { messageOf } from './rules'
import { getSession } from './session'

/** Panneau qui monte du bas. `children` reçoit de quoi le fermer. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    // Sinon l'ouverture place le curseur sur « Fermer »
    dialog.current?.querySelector<HTMLElement>('[data-first]')?.focus()
  }, [])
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
export const Header = ({ title, subtitle, back, children }: { title: string; subtitle?: string; back?: string; /** Boutons à icône, à droite du titre. */ children?: ReactNode }) => (
  <header className="head">
    {back !== undefined && <a className="square" href={back} aria-label="Retour"><Icon name="back" /></a>}
    <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {children && <div className="tools">{children}</div>}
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

/** Photo de l'article, ou son dessin, comme sur le site vitrine. */
export function ProductArt({ product: { name, category, image } }: { product: { name: string; category: string; image?: string | null } }) {
  const art = artFor(name, category, readTrade(getSession()?.shop?.trade))
  return <span className="art" style={{ background: tintFor(art).bg }}><Picture image={image} art={art} /></span>
}

const PAGE = 60
/** Longues listes : le début d'abord, la suite à la demande. `key` : revient au début quand la recherche change. */
export function useMore<T>(list: T[], key: string): [T[], ReactNode] {
  const [shown, setShown] = useState({ key, n: PAGE })
  const n = shown.key === key ? shown.n : PAGE
  const rest = list.length - n
  return [list.slice(0, n), rest > 0 && <button className="quiet" type="button" onClick={() => setShown({ key, n: n + PAGE })}>Afficher plus ({rest})</button>]
}

/** Une action à la fois ; `error` : message à montrer. `run` rend true si l'action a réussi. */
export function useTask(initialError = '') {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const running = useRef(false)
  const run = async (job: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false
    running.current = true
    setBusy(true)
    setError('')
    try {
      await job()
      return true
    } catch (e) {
      setError(messageOf(e))
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, error, run }
}
export type Task = ReturnType<typeof useTask>

/** Données lues sur le serveur à l'ouverture de l'écran ; `reload` garde l'affichage pendant la relecture. */
export function Remote<T>({ load, children }: { load: () => Promise<T>; children: (data: T, reload: () => Promise<void>) => ReactNode }) {
  const [data, setData] = useState<{ value: T } | null>(null)
  const [error, setError] = useState('')
  // Seule la lecture de l'ouverture compte : `load` change à chaque affichage
  const first = useRef(load)
  const reload = useCallback(async () => {
    setError('')
    try { setData({ value: await first.current() }) } catch (e) { setError(messageOf(e)) }
  }, [])
  useEffect(() => { void reload() }, [reload])
  if (data) return <>{error && <p className="error" role="alert">{error}</p>}{children(data.value, reload)}</>
  if (!error) return <div className="empty" role="status"><span className="spin" /><p>Chargement…</p></div>
  return <div className="empty"><p role="alert">{error}</p><button className="btn" type="button" onClick={() => void reload()}>Réessayer</button></div>
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; value: string; onChange: (v: string) => void; hint?: string; 'data-first'?: boolean }
export const Field = ({ label, hint, onChange, ...input }: FieldProps) => (
  <label>{label}
    <input {...input} onChange={(e) => onChange(e.target.value)} />
    {hint && <small>{hint}</small>}
  </label>
)

export function PasswordField({ label, hint, onChange, ...input }: FieldProps) {
  const [visible, setVisible] = useState(false)
  return (
    <label>{label}
      <span className="secret">
        <input {...input} type={visible ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible}>{visible ? 'Masquer' : 'Afficher'}</button>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  )
}

export const Switch = ({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label className="switch">
    <span className="label">{label}{hint && <small>{hint}</small>}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
  </label>
)

/** Formulaire d'un écran de réglage : erreur au-dessus du bouton, une seule action à la fois. */
export const Form = ({ task, action, onSubmit, children }: { task: Task; action: string; onSubmit: () => void; children: ReactNode }) => (
  <form className="field" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>
    {children}
    {task.error && <p className="error" role="alert">{task.error}</p>}
    <button className="btn" type="submit" disabled={task.busy}>{task.busy ? 'Un instant…' : action}</button>
  </form>
)

export interface Question { title: string; text: string; action: string; danger?: boolean; job: () => Promise<unknown> }
/** Demande de confirmation ; se ferme quand l'action a réussi. */
export function Confirm({ question, onClose }: { question: Question; onClose: () => void }) {
  const task = useTask()
  return (
    <Sheet label={question.title} onClose={onClose}>
      {(close) => <>
        <h1>{question.title}</h1>
        <p>{question.text}</p>
        {task.error && <p className="error" role="alert">{task.error}</p>}
        <button className={question.danger ? 'btn danger' : 'btn'} type="button" disabled={task.busy} onClick={() => void task.run(question.job).then((done) => { if (done) close() })}>
          {task.busy ? 'Un instant…' : question.action}
        </button>
        <button className="quiet" type="button" onClick={close}>Annuler</button>
      </>}
    </Sheet>
  )
}

/** Quitte un formulaire enregistré sans le laisser dans l'historique du bouton retour. */
export const leaveTo = (hash: string) => location.replace(`#${hash}`)
