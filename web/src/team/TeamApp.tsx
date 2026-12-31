import { useEffect, useState, useSyncExternalStore } from 'react'
import { Password, Profile } from './ProfileScreens'
import { isSuperAdmin, savePhoto } from './admin'
import { createEntry, editEntry, removeEntry, stockEntry, type ArticleForm } from './articles'
import { ArticleDetail, ArticleEditor } from './ArticleScreens'
import { BottomBar, type Tab } from './BottomBar'
import { itemCount, type CartLine } from './cart'
import { Chat } from './Chat'
import { nameOf } from './days'
import { invoicePaper, quotePaper, type Paper, type Ready, type Report } from './documents'
import { shortRef } from './figures'
import { History, SaleDetail } from './History'
import { Home } from './Home'
import { HouseSettings } from './HouseScreen'
import { ClosingScreen } from './ClosingScreen'
import { Stats } from './StatsScreen'
import { labelsReport } from './inventory'
import { Inventory } from './InventoryScreen'
import { Login } from './Login'
import { Menu } from './Menu'
import type { Client, Product, Quote, Sale, SaleItem } from './model'
import { messageEntry, quoteEditEntry, quoteEntry, retractEntry, returnEntry, saleEntry, type ClientInput, type QuoteEdit } from './outbox'
import { LockScreen, PinSettings, useLock } from './LockScreens'
import { NewShop, ShopAdmin, Shops } from './Platform'
import { ItemSheet, Products } from './Products'
import { usePwa } from './pwa'
import { QuoteDetail } from './QuoteScreens'
import { quoteRef } from './quotes'
import { Sell, type Payment } from './Sell'
import { getSession, patchSession, subscribeSession, type Session } from './session'
import { ShareSheet } from './ShareSheet'
import { ShopChoice } from './ShopChoice'
import { ShopSettings, Storefront } from './ShopSettings'
import { MemberDetail, NewMember, Team } from './Team'
import { leaveTo } from './ui'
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
  profil: 'all', 'mot-de-passe': 'all', pin: 'all', boutique: 'admin', vitrine: 'admin', maison: 'admin', equipe: 'admin', boutiques: 'super',
} as const
type Setting = keyof typeof SETTINGS
type View = { name: Tab | 'vendre' | 'discussion' | 'vente' | 'devis' | 'produit' | 'article' | 'inventaire' | 'cloture' | Setting; id?: string }
const VIEWS = ['produits', 'vendre', 'historique', 'devis', 'stats', 'discussion', 'inventaire', 'cloture'] as const
const isSetting = (name: string | undefined): name is Setting => name !== undefined && Object.hasOwn(SETTINGS, name)

/** L'écran est dans l'adresse (#produits, #vente/<id>) : le bouton retour du téléphone fonctionne. */
function viewOf(hash: string): View {
  const [name, id] = hash.replace('#', '').split('/')
  if ((name === 'vente' || name === 'devis' || name === 'produit' || name === 'article') && id) return { name, id }
  if (name === 'produits' && id === 'sans-prix') return { name, id }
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
  const needs = isSetting(view.name) ? SETTINGS[view.name] : view.name === 'stats' || view.name === 'article' || view.name === 'cloture' || (view.name === 'produits' && view.id) ? 'admin' : 'all'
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
  const [paper, setPaper] = useState<Paper | Report | Ready | null>(null)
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

  const later = () => (navigator.onLine ? '' : ', à envoyer au retour du réseau')
  const around = (client: Client | null, seller: string) => ({ shop: session.shop!, client, seller: nameOf(shop.people, seller) })
  const sell = async (payment: Payment, client: ClientInput | null) => {
    const { id, entry } = saleEntry(author, cart, data?.products ?? [], payment, client)
    await shop.write(entry)
    setCart([])
    setToast(`Vente #${shortRef(id)} enregistrée${later()}`)
    // Avec un client, la facture est proposée tout de suite, comme dans l'app Android
    const { rows } = entry
    if (rows.clients) setPaper(invoicePaper(rows.sales![0]!, rows.sale_items!, [], around(rows.clients[0]!, userId)))
  }
  const makeQuote = async (client: ClientInput) => {
    const { quote, entry } = quoteEntry(author, cart, data?.products ?? [], client)
    await shop.write(entry)
    setCart([])
    setToast(`Devis ${quoteRef(quote.id)} enregistré${later()}`)
    setPaper(quotePaper(quote, entry.rows.quote_items!, around(entry.rows.clients![0]!, userId)))
  }
  const editQuote = async (quote: Quote, change: QuoteEdit['change'], message: string) => {
    await shop.write(quoteEditEntry(quote.id, change))
    setToast(message)
    if (change.deleted_at) leaveTo('devis')
  }
  const convert = async (quote: Quote, payment: Payment) => {
    const lines = (data?.quote_items ?? []).filter((i) => i.quote_id === quote.id)
      .map((i): CartLine => ({ productId: i.product_id, name: i.product_name, listPrice: i.list_price, unitPrice: i.unit_price, quantity: i.quantity }))
    const { id, entry } = saleEntry(author, lines, data?.products ?? [], payment, null, new Date(), quote)
    await shop.write(entry)
    setToast(`Vente #${shortRef(id)} enregistrée${later()}`)
    leaveTo(`vente/${id}`)
  }
  const clientOf = (id: string | null) => data?.clients.find((c) => c.id === id) ?? null
  const shareSale = (s: Sale) => setPaper(invoicePaper(s, data!.sale_items.filter((i) => i.sale_id === s.id), data!.sale_returns, around(clientOf(s.client_id), s.seller_id)))
  const shareQuote = (q: Quote) => setPaper(quotePaper(q, data!.quote_items.filter((i) => i.quote_id === q.id), around(clientOf(q.client_id), q.seller_id)))
  const giveBack = async (line: SaleItem, quantity: number) => {
    await shop.write(returnEntry(author, line, quantity, stockOf(line.product_id)))
    setToast('Retour enregistré')
  }
  const saveArticle = async (form: ArticleForm, original: { product: Product; cost: number | null } | null) => {
    if (!original) {
      const { product, entry } = createEntry(author, form)
      await shop.write(entry)
      setToast(`${product.name} ajouté${later()}`)
      return
    }
    const entry = editEntry(author, original.product, original.cost, form)
    if (entry) await shop.write(entry)
    setToast(entry ? `Article enregistré${later()}` : 'Aucun changement')
    leaveTo(`produit/${original.product.id}`)
  }
  const moveStock = async (p: Product, delta: number, reason: 'restock' | 'adjustment') => {
    await shop.write(stockEntry(author, p, delta, reason))
    setToast(`Stock enregistré${later()}`)
  }
  const changePhoto = async (p: Product, photo: Blob | null) => {
    await savePhoto(session.shop!.id, p, photo)
    shop.refresh()
    setToast(photo ? 'Photo enregistrée' : 'Photo retirée')
  }
  const removeArticle = async (p: Product) => {
    await shop.write(removeEntry(author, p))
    setCart((lines) => lines.filter((l) => l.productId !== p.id))
    setToast(`${p.name} supprimé`)
    leaveTo('produits')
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
      case 'maison':
        // Le catalogue vient de l'appareil : attendre sa lecture
        return data ? <HouseSettings shopId={shopId} id={id} products={data.products} onSaved={setToast} /> : null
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
    if (view.name === 'accueil' || !shop.ready || !data) return <Home session={session} shop={shop} pwa={pwa} onMenu={() => setMenu(true)} />
    switch (view.name) {
      case 'stats': return <Stats data={data} shop={session.shop!} people={shop.people} onFile={setPaper} />
      case 'cloture': return <ClosingScreen shop={shop} data={data} info={session.shop!} onToast={setToast} onFile={setPaper} />
      case 'produits': return <Products key={view.id ?? ''} noCost={!!view.id} products={view.id ? data.products.filter((p) => !data.product_costs.some((c) => c.id === p.id)) : data.products} isAdmin={isAdmin} cart={cart} onLabels={(list) => setPaper(labelsReport(list, session.shop!))} />
      case 'produit': return (
        <ArticleDetail
          key={view.id} id={view.id!} data={data} isAdmin={isAdmin} cart={cart} onSell={(p) => setItem(p.id)} onStock={moveStock} onDelete={removeArticle} onPhoto={changePhoto}
          onLabel={(p) => setPaper(labelsReport([p], session.shop!))}
        />
      )
      case 'article': {
        const product = data.products.find((p) => p.id === view.id) ?? null
        if (!product && view.id !== 'nouveau') return <ArticleDetail id={view.id!} data={data} isAdmin cart={cart} onSell={() => undefined} onStock={moveStock} onDelete={removeArticle} onPhoto={changePhoto} onLabel={() => undefined} />
        return <ArticleEditor key={view.id} product={product} data={data} onSave={saveArticle} />
      }
      case 'inventaire': return <Inventory shop={shop} data={data} info={session.shop!} author={author} isAdmin={isAdmin} onToast={setToast} onReport={setPaper} />
      case 'vendre': return <Sell products={data.products} cart={cart} onCart={setCart} onOpen={(p) => setItem(p.id)} onSell={sell} onQuote={makeQuote} />
      case 'devis':
        if (view.id) return <QuoteDetail key={view.id} id={view.id} data={data} pending={shop.pending} people={shop.people} sellerId={sellerId} onShare={shareQuote} onEdit={editQuote} onConvert={convert} />
        return <History tab="devis" data={data} pending={shop.pending} people={shop.people} sellerId={sellerId} />
      case 'historique': return <History tab="historique" data={data} pending={shop.pending} people={shop.people} sellerId={sellerId} />
      case 'vente': return <SaleDetail key={view.id} id={view.id!} data={data} pending={shop.pending} people={shop.people} sellerId={sellerId} onReturn={giveBack} onShare={shareSale} />
      case 'discussion': return <Chat shop={shop} userId={session.userId} isAdmin={isAdmin} shopName={session.shop!.name} onSend={send} onRetract={(id) => shop.write(retractEntry(id))} />
    }
  }
  // Ces écrans s'ouvrent par-dessus les autres : la barre laisse la place au panier ou à la saisie
  const tab = view.name === 'devis' && !view.id ? 'historique' : TABS.find((t) => t === view.name) ?? null
  return (
    <>
      <main className="screen">
        {pwa.updateReady && (
          <div className="notice" role="status">
            <span>Une nouvelle version est prête.</span>
            <button type="button" onClick={pwa.applyUpdate}>Mettre à jour</button>
          </div>
        )}
        {shop.notices.length > 0 && (
          <div className="notice" role="status">
            <span>{shop.notices.join(' ')}</span>
            <button type="button" onClick={shop.forgetNotices}>Compris</button>
          </div>
        )}
        {screen()}
      </main>
      {(tab || (!shop.ready && !isSetting(view.name))) && <BottomBar tab={tab ?? 'accueil'} isAdmin={isAdmin} cartCount={itemCount(cart)} />}
      <p className={`toast${toast ? ' on' : ''}${isSetting(view.name) || view.id || view.name === 'inventaire' || view.name === 'cloture' ? ' down' : ''}`} role="status">{toast}</p>
      {opened && <ItemSheet key={opened.id} product={opened} cart={cart} onAdd={(lines, p) => { setCart(lines); setToast(`${p.name} ajouté au panier`) }} onClose={() => setItem(null)} />}
      {paper && <ShareSheet paper={paper} onClose={() => setPaper(null)} />}
      {menu && <Menu session={session} shop={shop} pwa={pwa} onClose={() => setMenu(false)} />}
    </>
  )
}
