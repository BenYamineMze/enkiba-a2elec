import { useEffect, useState } from 'react'
import { formatPrice } from '../format'
import { cancelInventory, validateInventory } from './admin'
import { countEntry, openEntry, parseCount } from './articles'
import type { Report } from './documents'
import { Icon } from './icons'
import { inventoryReport, openSession, reviewOf, signed, type InventoryLine } from './inventory'
import type { InventorySession, Product, ShopInfo } from './model'
import type { Author, ShopTables } from './outbox'
import { UserError } from './rules'
import { Scanner } from './Scanner'
import { filterProducts } from './stock'
import { Confirm, Field, Form, Header, ProductArt, Search, Segmented, Sheet, useMore, useTask } from './ui'
import type { ShopState } from './useShop'

const POLL_MS = 20_000
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
type CountTab = 'todo' | 'done' | 'gaps'

interface Props { shop: ShopState; data: ShopTables; info: ShopInfo; author: Author; isAdmin: boolean; onToast: (message: string) => void; onReport: (r: Report) => void }

/** Un admin ouvre, toute l'équipe compte (même hors ligne), un admin valide en ligne. */
export function Inventory(props: Props) {
  const { shop: { refreshOnly, write }, data, author, isAdmin } = props
  // Les comptages des autres arrivent pendant que l'écran est ouvert
  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') void refreshOnly(['inventory_sessions', 'inventory_counts']) }
    poll()
    const timer = setInterval(poll, POLL_MS)
    return () => clearInterval(timer)
  }, [refreshOnly])
  const task = useTask()
  const session = openSession(data.inventory_sessions)
  if (session) return <OpenInventory key={session.id} {...props} session={session} />
  return <>
    <Header title="Inventaire" back="#produits" />
    <div className="none">
      <h2>Aucun inventaire en cours</h2>
      <p>{isAdmin
        ? 'Ouvrez un inventaire : chacun scanne les articles et saisit la quantité comptée, même hors ligne. Vous validez ensuite les écarts, qui corrigent le stock.'
        : "Un admin doit ouvrir un inventaire pour que vous puissiez compter les articles."}</p>
    </div>
    {task.error && <p className="error" role="alert">{task.error}</p>}
    {isAdmin && <button className="btn" type="button" disabled={task.busy} onClick={() => void task.run(() => write(openEntry(author)))}>Démarrer un inventaire</button>}
  </>
}

function OpenInventory({ shop, data, info, author, isAdmin, onToast, onReport, session }: Props & { session: InventorySession }) {
  const [tab, setTab] = useState<CountTab>('todo')
  const [query, setQuery] = useState('')
  const [scanning, setScanning] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [ask, setAsk] = useState<'validate' | 'cancel' | null>(null)
  const review = reviewOf(session.id, data.products, data.inventory_counts, data.product_costs)
  const lines = { todo: review.uncounted, done: review.counted, gaps: review.gaps }[tab]
  const found = new Set(filterProducts(lines.map((l) => l.product), 'all', null, query).map((p) => p.id))
  const list = lines.filter((l) => found.has(l.product.id))
  const [shown, more] = useMore(list, `${tab} ${query}`)
  const total = data.products.length
  const done = review.counted.length

  const save = async (p: Product, counted: number) => {
    await shop.write(countEntry(author, session.id, p, counted))
    setQuery('')
    onToast(`${p.name} : ${counted}`)
  }
  const validate = async () => {
    // Tous les comptages d'abord : la validation ne porte que sur ce que le serveur a reçu
    const fresh = await shop.syncNow()
    if (fresh.pending.some((e) => e.kind === 'count')) throw new UserError("Des comptages n'ont pas encore été envoyés. Réessayez dans un instant.")
    if (openSession(fresh.data.inventory_sessions)?.id !== session.id) throw new UserError('Cet inventaire a déjà été clos sur un autre appareil')
    const final = reviewOf(session.id, fresh.data.products, fresh.data.inventory_counts, fresh.data.product_costs)
    const n = await validateInventory(session.id)
    shop.refresh()
    onToast(`Inventaire validé : ${n} ajustement${n > 1 ? 's' : ''} de stock`)
    onReport(inventoryReport(final, info, session.created_at))
  }
  const cancel = async () => {
    await cancelInventory(session.id)
    shop.refresh()
    onToast('Inventaire annulé, stock inchangé')
  }
  // Le comptage se fait à l'aveugle : seuls les admins voient les écarts
  const tabs = { todo: `À compter · ${review.uncounted.length}`, done: `Comptés · ${done}`, ...(isAdmin && { gaps: `Écarts · ${review.gaps.length}` }) } as Record<CountTab, string>
  return <>
    <Header title="Inventaire" subtitle={`Ouvert le ${when(session.created_at)}`} back="#produits" />
    <section className="recap">
      <b>{done} / {total} articles comptés</b>
      <progress max={total || 1} value={done} aria-label="Articles comptés" />
      {shop.pending.some((e) => e.rows.inventory_sessions) && <p>Pas encore envoyé : les autres appareils le verront après la synchronisation.</p>}
    </section>
    <div className="finder">
      <Search value={query} onChange={setQuery} label="Nom, catégorie ou code QR" />
      <button className="square" type="button" aria-label="Scanner un article" onClick={() => setScanning(true)}><Icon name="scan" /></button>
    </div>
    <Segmented label="Articles" value={tab} onChange={setTab} options={tabs} />
    {list.length === 0 && <p className="none">{query ? 'Aucun article ne correspond à la recherche.' : { todo: 'Tous les articles sont comptés.', done: "Aucun article compté pour l'instant.", gaps: 'Aucun écart : le compté correspond au stock attendu.' }[tab]}</p>}
    <ul className="rows">{shown.map((l) => <CountRow key={l.product.id} line={l} isAdmin={isAdmin} onOpen={() => setEditing(l.product)} />)}</ul>
    {more}
    {isAdmin && <>
      <button className="btn" type="button" disabled={done === 0} onClick={() => setAsk('validate')}>Valider l'inventaire</button>
      <button className="quiet" type="button" onClick={() => setAsk('cancel')}>Annuler l'inventaire</button>
    </>}
    {scanning && <Scanner products={data.products} onClose={() => setScanning(false)} onFound={(p) => { setScanning(false); setEditing(p) }} />}
    {editing && <CountSheet key={editing.id} line={[...review.counted, ...review.uncounted].find((l) => l.product.id === editing.id)} isAdmin={isAdmin} onSave={save} onClose={() => setEditing(null)} />}
    {ask === 'validate' && (
      <Confirm onClose={() => setAsk(null)} question={{
        title: "Valider l'inventaire ?", action: 'Valider', job: validate,
        text: [
          `${done} article${done > 1 ? 's' : ''} compté${done > 1 ? 's' : ''}, ${review.gaps.length} écart${review.gaps.length > 1 ? 's' : ''}.`,
          `Manquants : ${review.missing.units} (${formatPrice(review.missing.value)} KMF). Surplus : ${review.surplus.units} (${formatPrice(review.surplus.value)} KMF).`,
          ...(review.uncounted.length > 0 ? [`${review.uncounted.length} non compté${review.uncounted.length > 1 ? 's' : ''} : stock inchangé.`] : []),
          'Le stock est corrigé pour chaque écart, puis un rapport PDF est créé. Une connexion est nécessaire.',
        ].join(' '),
      }} />
    )}
    {ask === 'cancel' && (
      <Confirm onClose={() => setAsk(null)} question={{
        title: "Annuler l'inventaire ?", text: 'Les comptages sont abandonnés et le stock ne change pas. Une connexion est nécessaire.',
        action: "Annuler l'inventaire", danger: true, job: cancel,
      }} />
    )}
  </>
}

const CountRow = ({ line: { product: p, count, diff }, isAdmin, onOpen }: { line: InventoryLine; isAdmin: boolean; onOpen: () => void }) => (
  <li>
    <button type="button" onClick={onOpen}>
      <ProductArt name={p.name} category={p.category} />
      <span className="label"><b>{p.name}</b><small>{p.category}</small></span>
      {count && <span className="end"><strong>{count.counted}</strong>{isAdmin && diff !== 0 && <span className={`chip ${diff > 0 ? 'sky' : 'peach'}`}>{signed(diff)}</span>}</span>}
    </button>
  </li>
)

function CountSheet({ line, isAdmin, onSave, onClose }: { line?: InventoryLine; isAdmin: boolean; onSave: (p: Product, counted: number) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState('')
  const task = useTask()
  const n = parseCount(text)
  const p = line?.product
  const save = (close: () => void) => void task.run(async () => {
    if (!p) throw new UserError("Cet article n'existe plus")
    if (n === null) throw new UserError('Saisissez la quantité comptée')
    await onSave(p, n)
  }).then((done) => { if (done) close() })
  return (
    <Sheet label={p?.name ?? 'Comptage'} onClose={onClose}>
      {(close) => <>
        <h1>{p?.name}</h1>
        {isAdmin && p && <p>Stock attendu : {p.quantity}</p>}
        <Form task={task} action="Enregistrer" onSubmit={() => save(close)}>
          <Field
            label="Quantité comptée" inputMode="numeric" autoComplete="off" data-first value={text} onChange={(v) => setText(v.replace(/\D/g, '').slice(0, 6))}
            hint={line?.count ? `Déjà compté : ${line.count.counted} (${when(line.count.counted_at)}). La nouvelle saisie remplace l'ancienne.` : undefined}
          />
        </Form>
      </>}
    </Sheet>
  )
}
