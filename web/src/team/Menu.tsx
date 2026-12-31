import { useState } from 'react'
import { logout } from './auth'
import { Icon, type IconName } from './icons'
import { describePending } from './outbox'
import { hasPin } from './pin'
import type { Pwa } from './pwa'
import { patchSession, type Session } from './session'
import { getTheme, setTheme, THEMES, type Theme } from './theme'
import { Sheet } from './ui'
import type { ShopState } from './useShop'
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
export function Menu({ session, shop, pwa, onClose }: { session: Session; shop: ShopState; pwa: Pwa; onClose: () => void }) {
  const [page, setPage] = useState<'menu' | 'theme' | 'install' | 'logout' | 'shop'>('menu')
  const [theme, choose] = useState<Theme>(getTheme)
  const waiting = shop.pending.length > 0
  const refused = shop.pending.some((e) => e.error)

  return (
    <Sheet label="Menu utilisateur" onClose={onClose}>
      {(close) => {
        const go = (hash: string) => () => { close(); location.hash = hash }
        return <>
        {page === 'menu' && <>
          <header className="who">
            <span className="face">{userInitials(session)}</span>
            <span><b>{fullName(session)}</b><small>{session.email}</small></span>
            <span className="chip">{session.role === 'admin' ? 'Admin' : 'Vendeur'}</span>
          </header>
          <h2>Mon compte</h2>
          <ul className="group">
            <Row icon="person" tone="mint" label="Mon profil" onClick={go('profil')} />
            <Row icon="lock" tone="sky" label="Code PIN" value={hasPin() ? 'Activé' : 'Désactivé'} onClick={go('pin')} />
            <Row icon="contrast" tone="lav" label="Apparence" value={THEMES[theme]} onClick={() => setPage('theme')} />
            {pwa.install && <Row icon="phone" tone="sky" label="Installer l'app" onClick={() => (pwa.install === 'prompt' ? pwa.runInstall() : setPage('install'))} />}
          </ul>
          {(session.role === 'admin' || session.shopCount > 1 || session.superAdmin) && <>
            <h2>Boutique</h2>
            <ul className="group">
              {session.role === 'admin' && <>
                <Row icon="store" tone="peach" label="Ma boutique" onClick={go('boutique')} />
                <Row icon="people" tone="sky" label="Équipe" onClick={go('equipe')} />
              </>}
              {session.shopCount > 1 && <Row icon="swap" tone="sand" label="Changer de boutique" onClick={() => (waiting ? setPage('shop') : patchSession({ shop: null }))} />}
              {session.superAdmin && <Row icon="city" tone="lav" label="Toutes les boutiques" onClick={go('boutiques')} />}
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
        {(page === 'logout' || page === 'shop') && waiting && <>
          <h1>{refused ? 'Des écritures ont été refusées' : 'Un instant, tout n\'est pas envoyé'}</h1>
          <p>
            {refused ? 'Le serveur n\'a pas accepté : ' : 'À envoyer avant de quitter la boutique : '}{describePending(shop.pending)}.
            {shop.sync === 'offline' && ' Connectez cet appareil à internet, puis réessayez.'}
          </p>
          <button className="btn" type="button" disabled={shop.sync === 'syncing'} onClick={shop.refresh}>{shop.sync === 'syncing' ? 'Envoi en cours…' : 'Envoyer maintenant'}</button>
          {refused && page === 'logout' && <button className="quiet" type="button" onClick={() => void logout()}>Se déconnecter et les garder ici</button>}
        </>}
        {page === 'shop' && !waiting && <>
          <h1>Tout est envoyé</h1>
          <button className="btn" type="button" onClick={() => patchSession({ shop: null })}>Changer de boutique</button>
        </>}
        {page === 'logout' && !waiting && <>
          <h1>Se déconnecter ?</h1>
          <p>Les données de la boutique seront retirées de cet appareil. Il faudra internet pour vous reconnecter.</p>
          <button className="btn danger" type="button" onClick={() => void logout()}>Se déconnecter</button>
        </>}
        {page !== 'menu' && <button className="quiet" type="button" onClick={() => setPage('menu')}>Retour</button>}
        </>
      }}
    </Sheet>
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
