import { useEffect, useState, useSyncExternalStore } from 'react'
import { Password, Profile } from './ProfileScreens'
import { isSuperAdmin } from './admin'
import { BottomBar, type Tab } from './BottomBar'
import { itemCount, type CartLine } from './cart'
import { Chat } from './Chat'
import { shortRef } from './figures'
import { History, SaleDetail } from './History'
import { Home } from './Home'
import { Login } from './Login'
import { Menu } from './Menu'
import type { SaleItem } from './model'
import { messageEntry, retractEntry, returnEntry, saleEntry, type ClientInput } from './outbox'
import { LockScreen, PinSettings, useLock } from './LockScreens'
import { NewShop, ShopAdmin, Shops } from './Platform'
import { ItemSheet, Products } from './Products'
import { usePwa } from './pwa'
import { Sell, type Payment } from './Sell'
import { getSession, patchSession, subscribeSession, type Session } from './session'
import { ShopChoice } from './ShopChoice'
import { ShopSettings, Storefront } from './ShopSettings'
import { MemberDetail, NewMember, Team } from './Team'
import { useShop } from './useShop'
import { firstName } from './user'

/** App de l'équipe (/app) : connexion, choix de la boutique, puis les écrans. */
export function TeamApp() {
  const session = useSyncExternalStore(subscribeSession, getSession)
  const [notice, setNotice] = useState('')
  const [locked, unlock] = useLock(session !== null)
  if (!session) return <Login notice={notice} onLogin={() => setNotice('')} />
  return (
    <>
      <div className={locked ? 'behind' : undefined}>
        {session.shop
          ? (
            <Shop
              key={`${session.userId}-${session.shop.id}`} session={session} onLeave={setNotice}
              onUnavailable={() => setNotice("Votre boutique est suspendue ou votre accès a été retiré. Contactez l'administrateur.")}
            />
          )
          : <ShopChoice userId={session.userId} />}
      </div>
      {locked && <LockScreen name={firstName(session)} onUnlock={unlock} onLeave={setNotice} />}
    </>
  )
}

const TABS = ['accueil', 'produits', 'historique', 'stats'] as const satisfies readonly Tab[]
/** Réglages ouverts depuis le menu de l'avatar, et qui peut les voir. */
const SETTINGS = {
  profil: 'all', 'mot-de-passe': 'all', pin: 'all', boutique: 'admin', vitrine: 'admin', equipe: 'admin', boutiques: 'super',
} as const
type Setting = keyof typeof SETTINGS
type View = { name: Tab | 'vendre' | 'discussion' | 'vente' | Setting; id?: string }
const VIEWS = ['produits', 'vendre', 'historique', 'stats', 'discussion'] as const
const isSetting = (name: string | undefined): name is Setting => name !== undefined && Object.hasOwn(SETTINGS, name)

/** L'écran est dans l'adresse (#produits, #vente/<id>) : le bouton retour du téléphone fonctionne. */
function viewOf(hash: string): View {
  const [name, id] = hash.replace('#', '').split('/')
  if (name === 'vente' && id) return { name, id }
  if (isSetting(name)) return { name, id }
  return { name: VIEWS.find((v) => v === name) ?? 'accueil' }
}

function useView({ role, superAdmin }: Session): View {
  const [view, setView] = useState(() => viewOf(location.hash))
  useEffect(() => {
    const change = () => { setView(viewOf(location.hash)); scrollTo(0, 0) }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  const needs = isSetting(view.name) ? SETTINGS[view.name] : view.name === 'stats' ? 'admin' : 'all'
  // Le serveur refuserait de toute façon : l'écran ne s'ouvre pas
  return (needs === 'admin' && role !== 'admin') || (needs === 'super' && !superAdmin) ? { name: 'accueil' } : view
}

function Shop({ session, onUnavailable, onLeave }: { session: Session; onUnavailable: () => void; onLeave: (reason: string) => void }) {
  const shop = useShop(session, onUnavailable)
  const pwa = usePwa()
  const isAdmin = session.role === 'admin'
  const view = useView(session)
  const [menu, setMenu] = useState(false)
  const [cart, setCart] = useState<CartLine[]>([])
  const [item, setItem] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  // Une fois par ouverture ; hors ligne, on garde la dernière réponse
  const { userId } = session
  useEffect(() => { void isSuperAdmin(userId).then((superAdmin) => patchSession({ superAdmin })).catch(() => undefined) }, [userId])

  const author = { userId: session.userId, shopId: session.shop!.id }
  const sellerId = isAdmin ? null : session.userId
  const { data } = shop
  const opened = data?.products.find((p) => p.id === item)
  const stockOf = (id: string) => data?.products.find((p) => p.id === id)?.quantity ?? 0

  const sell = async (payment: Payment, client: ClientInput | null) => {
    const { id, entry } = saleEntry(author, cart, data?.products ?? [], payment, client)
    await shop.write(entry)
    setCart([])
    setToast(`Vente #${shortRef(id)} enregistrée${navigator.onLine ? '' : ', à envoyer au retour du réseau'}`)
  }
  const giveBack = async (line: SaleItem, quantity: number) => {
    await shop.write(returnEntry(author, line, quantity, stockOf(line.product_id)))
    setToast('Retour enregistré')
  }
  const send = async (text: string) => {
    const entry = messageEntry(author, text)
    if (entry) await shop.write(entry)
  }

  // La synchro relit tout de suite ce que le serveur vient d'enregistrer
  const saved = (message: string) => { setToast(message); shop.refresh() }
  const settings = (name: Setting, id?: string) => {
    const shopId = session.shop!.id
    switch (name) {
      case 'profil': return <Profile session={session} onSaved={saved} />
      case 'mot-de-passe': return <Password email={session.email} onSaved={setToast} />
      case 'pin': return <PinSettings onSaved={setToast} onLeave={onLeave} />
      case 'boutique': return <ShopSettings shop={session.shop!} onSaved={saved} />
      case 'vitrine': return <Storefront shopId={shopId} onSaved={setToast} />
      case 'equipe':
        if (!id) return <Team shopId={shopId} me={userId} />
        return id === 'nouveau' ? <NewMember shopId={shopId} onSaved={saved} /> : <MemberDetail key={id} shopId={shopId} id={id} me={userId} onSaved={saved} />
      case 'boutiques':
        if (!id) return <Shops />
        return id === 'nouvelle' ? <NewShop onSaved={setToast} /> : <ShopAdmin key={id} id={id} me={userId} currentShopId={shopId} onSaved={saved} />
    }
  }
  const screen = () => {
    if (isSetting(view.name)) return settings(view.name, view.id)
    if (view.name === 'accueil' || view.name === 'stats' || !shop.ready || !data) {
      return view.name === 'stats'
        ? (
          <div className="empty">
            <h1>Statistiques</h1>
            <p>Cet écran arrive dans une prochaine étape. En attendant, utilisez l'app Android.</p>
            <a className="btn" href="#">Retour à l'accueil</a>
          </div>
        )
        : <Home session={session} shop={shop} pwa={pwa} onMenu={() => setMenu(true)} />
    }
    switch (view.name) {
      case 'produits': return <Products products={data.products} isAdmin={isAdmin} cart={cart} onOpen={(p) => setItem(p.id)} />
      case 'vendre': return <Sell products={data.products} cart={cart} onCart={setCart} onOpen={(p) => setItem(p.id)} onSubmit={sell} />
      case 'historique': return <History data={data} pending={shop.pending} people={shop.people} sellerId={sellerId} />
      case 'vente': return <SaleDetail key={view.id} id={view.id!} data={data} pending={shop.pending} people={shop.people} sellerId={sellerId} onReturn={giveBack} />
      case 'discussion': return <Chat shop={shop} userId={session.userId} isAdmin={isAdmin} shopName={session.shop!.name} onSend={send} onRetract={(id) => shop.write(retractEntry(id))} />
    }
  }
  // Ces écrans s'ouvrent par-dessus les autres : la barre laisse la place au panier ou à la saisie
  const tab = TABS.find((t) => t === view.name) ?? null
  return (
    <>
      <main className="screen">
        {pwa.updateReady && (
          <div className="notice" role="status">
            <span>Une nouvelle version est prête.</span>
            <button type="button" onClick={pwa.applyUpdate}>Mettre à jour</button>
          </div>
        )}
        {screen()}
      </main>
      {(tab || (!shop.ready && !isSetting(view.name))) && <BottomBar tab={tab ?? 'accueil'} isAdmin={isAdmin} cartCount={itemCount(cart)} />}
      <p className={`toast${toast ? ' on' : ''}${isSetting(view.name) ? ' low' : ''}`} role="status">{toast}</p>
      {opened && <ItemSheet key={opened.id} product={opened} cart={cart} onAdd={(lines, p) => { setCart(lines); setToast(`${p.name} ajouté au panier`) }} onClose={() => setItem(null)} />}
      {menu && <Menu session={session} shop={shop} pwa={pwa} onClose={() => setMenu(false)} />}
    </>
  )
}
