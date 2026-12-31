import { useEffect, useState, useSyncExternalStore } from 'react'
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
import { ItemSheet, Products } from './Products'
import { usePwa } from './pwa'
import { Sell, type Payment } from './Sell'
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

type View = { name: Tab | 'discussion' | 'vente'; id?: string }
const VIEWS = ['produits', 'vendre', 'historique', 'stats', 'discussion'] as const

/** L'écran est dans l'adresse (#produits, #vente/<id>) : le bouton retour du téléphone fonctionne. */
function viewOf(hash: string): View {
  const [name, id] = hash.replace('#', '').split('/')
  if (name === 'vente' && id) return { name, id }
  return { name: VIEWS.find((v) => v === name) ?? 'accueil' }
}

function useView(isAdmin: boolean): View {
  const [view, setView] = useState(() => viewOf(location.hash))
  useEffect(() => {
    const change = () => { setView(viewOf(location.hash)); scrollTo(0, 0) }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  // Les statistiques sont réservées aux admins
  return view.name === 'stats' && !isAdmin ? { name: 'accueil' } : view
}

function Shop({ session, onUnavailable }: { session: Session; onUnavailable: () => void }) {
  const shop = useShop(session, onUnavailable)
  const pwa = usePwa()
  const isAdmin = session.role === 'admin'
  const view = useView(isAdmin)
  const [menu, setMenu] = useState(false)
  const [cart, setCart] = useState<CartLine[]>([])
  const [item, setItem] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])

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

  const screen = () => {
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
  const tab = view.name === 'vendre' || view.name === 'vente' || view.name === 'discussion' ? null : view.name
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
      {(tab || !shop.ready) && <BottomBar tab={tab ?? 'accueil'} isAdmin={isAdmin} cartCount={itemCount(cart)} />}
      <p className={toast ? 'toast on' : 'toast'} role="status">{toast}</p>
      {opened && <ItemSheet key={opened.id} product={opened} cart={cart} onAdd={(lines, p) => { setCart(lines); setToast(`${p.name} ajouté au panier`) }} onClose={() => setItem(null)} />}
      {menu && <Menu session={session} shop={shop} pwa={pwa} onClose={() => setMenu(false)} />}
    </>
  )
}
