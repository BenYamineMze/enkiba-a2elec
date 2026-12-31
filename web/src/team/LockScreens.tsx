import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { logout } from './auth'
import { Icon } from './icons'
import { checkPin, disablePin, enablePin, hasPin, isTooSimple, PIN_LENGTH, shouldLock } from './pin'
import { Header } from './ui'

/** Verrouillé à l'ouverture, puis après deux minutes en arrière-plan. */
export function useLock(connected: boolean): [boolean, () => void] {
  const [locked, setLocked] = useState(hasPin)
  const since = useRef<number | null>(null)
  useEffect(() => {
    const change = () => {
      if (document.visibilityState === 'hidden') { since.current = Date.now(); return }
      if (since.current !== null && shouldLock(since.current, Date.now()) && hasPin()) setLocked(true)
      since.current = null
    }
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  // Déconnecté : le code est effacé, la prochaine session commence ouverte
  useEffect(() => { if (!connected) setLocked(false) }, [connected])
  return [locked && connected, useCallback(() => setLocked(false), [])]
}

/** Clavier à quatre chiffres ; `onPin` reçoit le code complet, puis la saisie s'efface. */
function Pad({ title, hint, error, onPin }: { title: string; hint: string; error: string; onPin: (pin: string) => void | Promise<void> }) {
  const [entered, setEntered] = useState('')
  const typed = useRef('')
  const busy = useRef(false)
  const pad = useRef<HTMLDivElement>(null)
  useEffect(() => pad.current?.focus(), [])
  const show = (v: string) => { typed.current = v; setEntered(v) }
  const press = async (digit: string) => {
    if (busy.current) return
    show(typed.current + digit)
    if (typed.current.length < PIN_LENGTH) return
    busy.current = true
    try { await onPin(typed.current) } finally { busy.current = false; show('') }
  }
  const erase = () => { if (!busy.current) show(typed.current.slice(0, -1)) }
  const key = (e: KeyboardEvent) => {
    if (/^\d$/.test(e.key)) void press(e.key)
    else if (e.key === 'Backspace') erase()
  }
  return (
    <div className="pad" ref={pad} tabIndex={-1} onKeyDown={key}>
      <h1>{title}</h1>
      <p className={error ? 'error' : undefined} role="status">{error || hint}</p>
      <div className="dots" role="img" aria-label={`${entered.length} chiffres saisis sur ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => <i key={i} className={i < entered.length ? 'on' : ''} />)}
      </div>
      <div className="keys">
        {[...'123456789'].map((d) => <button key={d} type="button" onClick={() => void press(d)}>{d}</button>)}
        <span />
        <button type="button" onClick={() => void press('0')}>0</button>
        <button type="button" aria-label="Effacer" onClick={erase}><Icon name="back" size={26} /></button>
      </div>
    </div>
  )
}

const wrong = (left: number) => left === 1 ? 'Code incorrect. Dernier essai avant la déconnexion.' : `Code incorrect. Encore ${left} essais.`

/**
 * Écran de verrouillage, par-dessus tout le reste : le panier et la synchronisation continuent derrière.
 * `onLeave` reçoit la raison à montrer sur l'écran de connexion.
 */
export function LockScreen({ name, onUnlock, onLeave }: { name: string; onUnlock: () => void; onLeave: (reason: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [forgot, setForgot] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // Le navigateur peut fermer un panneau de force (touche Échap répétée) : on le rouvre
  const open = () => { if (dialog.current && !dialog.current.open) dialog.current.showModal() }
  useEffect(open, [])
  const leave = (reason: string) => { setLeaving(true); onLeave(reason); void logout() }
  const check = async (pin: string) => {
    const left = await checkPin(pin)
    if (left === null) onUnlock()
    else if (left === 0) leave('Trop de codes incorrects. Reconnectez-vous avec votre mot de passe.')
    else setError(wrong(left))
  }
  return (
    <dialog ref={dialog} className="lock" aria-label="Enkiba est verrouillée" onCancel={(e) => e.preventDefault()} onClose={open}>
      {leaving ? <div className="empty" role="status"><span className="spin" /><p>Déconnexion…</p></div>
        : forgot ? (
          <div className="pad">
            <h1>Code oublié ?</h1>
            <p>Vous allez être déconnecté. Il faudra internet, votre e-mail et votre mot de passe pour revenir. Ce qui n'est pas encore envoyé reste gardé sur cet appareil.</p>
            <button className="btn danger" type="button" onClick={() => leave('')}>Se déconnecter</button>
            <button className="quiet" type="button" onClick={() => setForgot(false)}>Retour</button>
          </div>
        ) : <>
          <img src="/app/icon-192.png" width="64" height="64" alt="" />
          <Pad title={name ? `Bonjour, ${name}` : 'Bonjour'} hint="Saisissez votre code" error={error} onPin={check} />
          <button className="quiet" type="button" onClick={() => setForgot(true)}>Code oublié ?</button>
        </>}
    </dialog>
  )
}

type Step = 'overview' | 'current' | 'new' | 'confirm'

export function PinSettings({ onSaved, onLeave }: { onSaved: (message: string) => void; onLeave: (reason: string) => void }) {
  const [step, setStep] = useState<Step>(() => (hasPin() ? 'overview' : 'new'))
  const [turningOff, setTurningOff] = useState(false)
  const [first, setFirst] = useState('')
  const [error, setError] = useState('')
  const go = (next: Step, message = '') => { setStep(next); setError(message) }

  const current = async (pin: string) => {
    const left = await checkPin(pin)
    if (left === 0) { onLeave('Trop de codes incorrects. Reconnectez-vous avec votre mot de passe.'); return logout() }
    if (left !== null) return setError(wrong(left))
    if (!turningOff) return go('new')
    disablePin()
    onSaved('Code PIN désactivé')
    go('new')
    location.hash = ''
  }
  const choose = (pin: string) => {
    if (isTooSimple(pin)) return setError('Code trop simple : évitez 1234, 0000…')
    setFirst(pin)
    go('confirm')
  }
  const confirm = async (pin: string) => {
    if (pin !== first) return go('new', 'Les deux codes sont différents. Recommencez.')
    const changed = hasPin()
    await enablePin(pin)
    onSaved(changed ? 'Code PIN modifié' : 'Code PIN activé')
    go('overview')
  }
  return <>
    <Header title="Code PIN" back="#" />
    {step === 'overview' && <>
      <div className="recap"><b>Code PIN activé</b><p>Enkiba demande votre code à l'ouverture et après 2 minutes en arrière-plan. Après 5 erreurs, il faut se reconnecter avec le mot de passe.</p></div>
      <button className="btn" type="button" onClick={() => { setTurningOff(false); go('current') }}>Changer le code</button>
      <button className="quiet" type="button" onClick={() => { setTurningOff(true); go('current') }}>Désactiver le code</button>
    </>}
    {step === 'current' && <Pad key="current" title="Code actuel" hint="Saisissez votre code actuel" error={error} onPin={current} />}
    {step === 'new' && <Pad key="new" title="Choisissez un code" hint="Quatre chiffres, propres à cet appareil" error={error} onPin={choose} />}
    {step === 'confirm' && <Pad key="confirm" title="Confirmez le code" hint="Saisissez-le une seconde fois" error={error} onPin={confirm} />}
  </>
}
