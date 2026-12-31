import { useEffect, useRef, useState } from 'react'
import { logout } from './auth'
import { Icon, type IconName } from './icons'
import type { Pwa } from './pwa'
import { patchSession, type Session } from './session'
import { getTheme, setTheme, THEMES, type Theme } from './theme'
import { fullName, userInitials } from './user'

const Row = ({ icon, tone, label, value, onClick }: { icon: IconName; tone: string; label: string; value?: string; onClick: () => void }) => (
  <li>
    <button type="button" onClick={onClick}>
      <span className={`badge ${tone}`}><Icon name={icon} size={20} /></span>
      <span className="label">{label}</span>
      {value && <small>{value}</small>}
      <Icon name="chevron" size={20} />
    </button>
  </li>
)

/** Menu de l'avatar : panneau qui monte du bas, comme dans l'app Android. */
export function Menu({ session, pwa, onClose }: { session: Session; pwa: Pwa; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<'menu' | 'theme' | 'install' | 'logout'>('menu')
  const [theme, choose] = useState<Theme>(getTheme)
  useEffect(() => { dialog.current?.showModal() }, [])
  const close = () => dialog.current?.close()

  return (
    <dialog ref={dialog} className="sheet" aria-label="Menu utilisateur" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) close() }}>
      <div className="inside">
        <button className="x" type="button" aria-label="Fermer" onClick={close}><Icon name="close" size={20} /></button>
        {page === 'menu' && <>
          <header className="who">
            <span className="face">{userInitials(session)}</span>
            <span><b>{fullName(session)}</b><small>{session.email}</small></span>
            <span className="chip">{session.role === 'admin' ? 'Admin' : 'Vendeur'}</span>
          </header>
          <h2>Mon compte</h2>
          <ul className="group">
            <Row icon="contrast" tone="lav" label="Apparence" value={THEMES[theme]} onClick={() => setPage('theme')} />
            {pwa.install && <Row icon="phone" tone="sky" label="Installer l'app" onClick={() => (pwa.install === 'prompt' ? pwa.runInstall() : setPage('install'))} />}
          </ul>
          {session.shopCount > 1 && <>
            <h2>Boutique</h2>
            <ul className="group">
              <Row icon="swap" tone="sand" label="Changer de boutique" onClick={() => patchSession({ shop: null })} />
            </ul>
          </>}
          <ul className="group last">
            <Row icon="logout" tone="danger" label="Se déconnecter" onClick={() => setPage('logout')} />
          </ul>
        </>}
        {page === 'theme' && <>
          <h1>Apparence</h1>
          <fieldset className="group">
            <legend className="hidden">Apparence</legend>
            {(Object.keys(THEMES) as Theme[]).map((t) => (
              <label key={t}>
                <input type="radio" name="theme" checked={theme === t} onChange={() => { choose(t); setTheme(t) }} />
                <span className="label">{THEMES[t]}</span>
                {t === 'system' && <small>Suit le réglage du téléphone</small>}
              </label>
            ))}
          </fieldset>
        </>}
        {page === 'install' && <InstallSteps />}
        {page === 'logout' && <>
          <h1>Se déconnecter ?</h1>
          <p>Les données de la boutique seront retirées de cet appareil. Il faudra internet pour vous reconnecter.</p>
          <button className="btn danger" type="button" onClick={() => void logout()}>Se déconnecter</button>
        </>}
        {page !== 'menu' && <button className="quiet" type="button" onClick={() => setPage('menu')}>Retour</button>}
      </div>
    </dialog>
  )
}

const InstallSteps = () => (
  <>
    <h1>Installer sur l'iPhone</h1>
    <ol className="steps">
      <li>Ouvrez cette page dans <b>Safari</b>.</li>
      <li>Touchez <b>Partager</b> <Icon name="share" size={18} /></li>
      <li>Choisissez <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</li>
      <li>Ouvrez Enkiba depuis sa nouvelle icône et connectez-vous.</li>
    </ol>
  </>
)
