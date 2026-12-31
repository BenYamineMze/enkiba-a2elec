import { useEffect, useState, useSyncExternalStore } from 'react'
import { BottomBar, type Tab } from './BottomBar'
import { Home } from './Home'
import { Login } from './Login'
import { Menu } from './Menu'
import { usePwa } from './pwa'
import { getSession, subscribeSession, type Session } from './session'
import { ShopChoice } from './ShopChoice'
import { useShop } from './useShop'

/** App de l'équipe (/app) : connexion, choix de la boutique, puis les écrans. */
export function TeamApp() {
  const session = useSyncExternalStore(subscribeSession, getSession)
  const [notice, setNotice] = useState('')
  if (!session) return <Login notice={notice} onLogin={() => setNotice('')} />
  if (!session.shop) return <ShopChoice userId={session.userId} />
  return (
    <Shop
      key={`${session.userId}-${session.shop.id}`} session={session}
      onUnavailable={() => setNotice("Votre boutique est suspendue ou votre accès a été retiré. Contactez l'administrateur.")}
    />
  )
}

const tabOf = (hash: string): Tab => {
  const name = hash.replace('#', '')
  return name === 'produits' || name === 'vendre' || name === 'historique' || name === 'stats' ? name : 'accueil'
}

function useTab(isAdmin: boolean): Tab {
  const [tab, setTab] = useState(() => tabOf(location.hash))
  useEffect(() => {
    const change = () => { setTab(tabOf(location.hash)); scrollTo(0, 0) }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  // Les statistiques sont réservées aux admins
  return tab === 'stats' && !isAdmin ? 'accueil' : tab
}

const SOON: Record<Exclude<Tab, 'accueil'>, string> = {
  vendre: 'Vendre', produits: 'Produits', historique: 'Historique', stats: 'Statistiques',
}

function Shop({ session, onUnavailable }: { session: Session; onUnavailable: () => void }) {
  const shop = useShop(session, onUnavailable)
  const pwa = usePwa()
  const isAdmin = session.role === 'admin'
  const tab = useTab(isAdmin)
  const [menu, setMenu] = useState(false)
  return (
    <>
      <main className="screen">
        {pwa.updateReady && (
          <div className="notice" role="status">
            <span>Une nouvelle version est prête.</span>
            <button type="button" onClick={pwa.applyUpdate}>Mettre à jour</button>
          </div>
        )}
        {tab === 'accueil'
          ? <Home session={session} shop={shop} pwa={pwa} onMenu={() => setMenu(true)} />
          : (
            <div className="empty">
              <h1>{SOON[tab]}</h1>
              <p>Cet écran arrive dans une prochaine étape. En attendant, utilisez l'app Android.</p>
              <a className="btn" href="#">Retour à l'accueil</a>
            </div>
          )}
      </main>
      <BottomBar tab={tab} isAdmin={isAdmin} />
      {menu && <Menu session={session} pwa={pwa} onClose={() => setMenu(false)} />}
    </>
  )
}
