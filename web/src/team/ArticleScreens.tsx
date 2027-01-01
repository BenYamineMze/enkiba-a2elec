import { useEffect, useRef, useState } from 'react'
import { formatPrice } from '../format'
import { readTrade } from '../trades'
import { loadVisibility, setVisibility } from './admin'
import { DEFAULT_CATEGORIES, emptyForm, formOf, marginOf, parseCount, soldOf, type ArticleForm } from './articles'
import { parsePrice, quantityOf, type CartLine } from './cart'
import { formatCompact } from './figures'
import { Icon } from './icons'
import type { Product } from './model'
import type { ShopTables } from './outbox'
import { dataUrl, shrink } from './photo'
import { messageOf, UserError } from './rules'
import { getSession } from './session'
import { categoriesOf, levelOf, stockLabel } from './stock'
import { Confirm, Field, Form, Header, ProductArt, Segmented, Sheet, Switch, useTask } from './ui'

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6)
const amount = (v: string) => v.replace(/[^\d,.\s]/g, '')
const percent = (rate: number | null) => (rate === null ? '' : ` · ${Math.round(rate * 100)} %`)
export const costOf = (data: ShopTables, id: string) => data.product_costs.find((c) => c.id === id)?.cost_price ?? null

const Gone = ({ title }: { title: string }) => <><Header title={title} back="#produits" /><p className="none">Cet article n'existe plus.</p></>

export function ArticleDetail({ id, data, isAdmin, cart, onSell, onStock, onDelete, onLabel, onPhoto }: {
  id: string; data: ShopTables; isAdmin: boolean; cart: CartLine[]
  onSell: (p: Product) => void; onStock: (p: Product, delta: number, reason: 'restock' | 'adjustment') => Promise<void>
  onDelete: (p: Product) => Promise<void>; onLabel: (p: Product) => void
  onPhoto: (p: Product, photo: Blob | null) => Promise<void>
}) {
  const [open, setOpen] = useState<'stock' | 'delete' | 'photo' | null>(null)
  const p = data.products.find((x) => x.id === id)
  if (!p) return <Gone title="Article" />
  const cost = costOf(data, id)
  const margin = cost === null ? null : marginOf(p.price, cost)
  const inCart = quantityOf(cart, id)
  const code = p.qr_code?.trim()
  return <>
    <Header title="Article" back="#produits" />
    <section className="item">
      <header>{isAdmin
        ? <button className="photo" type="button" aria-label={p.image ? 'Changer la photo' : 'Ajouter une photo'} onClick={() => setOpen('photo')}><ProductArt product={p} /><i><Icon name="camera" size={16} /></i></button>
        : <ProductArt product={p} />}<div><h1>{p.name}</h1><p>{p.category}</p></div></header>
    </section>
    <section className={`recap${{ ok: '', low: ' peach', out: ' danger' }[levelOf(p)]}`}>
      <p>{stockLabel(p)}</p>
      <p className="amount">{formatPrice(p.price)} <small>KMF</small></p>
      <dl>
        <div><dt>Vendus, moins les retours</dt><dd>{soldOf(id, data.sale_items, data.sale_returns, data.sales)}</dd></div>
        <div><dt>Seuil d'alerte</dt><dd>{p.low_stock_threshold}</dd></div>
        <div><dt>Stock de référence</dt><dd>{p.initial_stock > 0 ? p.initial_stock : '—'}</dd></div>
        {!!p.pack_size && <div><dt>Carton de {p.pack_size}</dt><dd>{formatPrice(p.pack_price ?? 0)} KMF</dd></div>}
        {isAdmin && <div><dt>Valeur du stock</dt><dd>{formatCompact(p.price * p.quantity, formatPrice)} KMF</dd></div>}
      </dl>
    </section>
    {p.quantity > 0 && <button className="btn" type="button" onClick={() => onSell(p)}>Vendre cet article</button>}
    {inCart > 0 && <a className="quiet center" href="#vendre">{inCart} au panier : voir la vente</a>}
    {isAdmin && (
      <div className="choices">
        <button type="button" onClick={() => setOpen('stock')}>Stock</button>
        <a href={`#article/${id}`}>Modifier</a>
        <button className="red" type="button" onClick={() => setOpen('delete')}>Supprimer</button>
      </div>
    )}
    {isAdmin && (
      <section className="group facts">
        <h2>Prix d'achat et marge</h2>
        {cost === null || !margin
          ? <p>Prix d'achat non renseigné : cet article n'est pas compté dans les marges. Ajoutez-le avec « Modifier ».</p>
          : <>
            <p className="line"><span>Prix d'achat</span><b>{formatPrice(cost)} KMF</b></p>
            <p className="line"><span>Marge par unité</span><b className={margin.amount < 0 ? 'error' : undefined}>{margin.amount < 0 && '−\u00a0'}{formatPrice(Math.abs(margin.amount))} KMF{percent(margin.rate)}</b></p>
            <p className="line"><span>Stock au prix d'achat</span><b>{formatPrice(cost * Math.max(0, p.quantity))} KMF</b></p>
          </>}
      </section>
    )}
    {p.description && <section className="group facts"><h2>Description</h2><p>{p.description}</p></section>}
    {isAdmin && <SiteSwitch key={id} id={id} />}
    {code && (
      <section className="group facts qr">
        <QrImage code={code} name={p.name} />
        <small>{code}</small>
        <button className="quiet" type="button" onClick={() => onLabel(p)}>Étiquette à imprimer</button>
      </section>
    )}
    {open === 'stock' && <StockSheet product={p} onSave={(delta, reason) => onStock(p, delta, reason)} onClose={() => setOpen(null)} />}
    {open === 'photo' && <PhotoSheet product={p} onSave={(photo) => onPhoto(p, photo)} onClose={() => setOpen(null)} />}
    {open === 'delete' && (
      <Confirm onClose={() => setOpen(null)} question={{
        title: 'Supprimer cet article ?', text: `${p.name} disparaît du catalogue et du site. Les ventes passées restent dans l'historique.`,
        action: 'Supprimer', danger: true, job: () => onDelete(p),
      }} />
    )}
  </>
}

/** Photo : réduite ici, montrée telle qu'elle sera, puis envoyée. Demande une connexion. */
function PhotoSheet({ product: p, onSave, onClose }: { product: Product; onSave: (photo: Blob | null) => Promise<void>; onClose: () => void }) {
  const [next, setNext] = useState<{ blob: Blob; url: string } | null>(null)
  const [reading, setReading] = useState(false)
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const task = useTask()
  const read = async (file: File | undefined) => {
    if (!file) return
    setReading(true)
    setProblem('')
    try {
      const blob = await shrink(file)
      setNext({ blob, url: await dataUrl(blob) })
    } catch (e) { setProblem(messageOf(e)) } finally { setReading(false) }
  }
  const save = (photo: Blob | null, close: () => void) => void task.run(() => onSave(photo)).then((done) => { if (done) close() })
  const busy = reading || task.busy
  return (
    <Sheet label="Photo" onClose={onClose}>
      {(close) => <>
        <h1>Photo</h1>
        <p>{next ? `Aperçu · ${Math.max(1, Math.round(next.blob.size / 1024))} Ko` : p.image ? p.name : "Sans photo, l'article garde son dessin."}</p>
        <div className="preview">{next ? <img src={next.url} alt={`Nouvelle photo de ${p.name}`} /> : <ProductArt product={p} />}</div>
        {(problem || task.error) && <p className="error" role="alert">{problem || task.error}</p>}
        {/* Ces formats seulement : l'iPhone convertit alors lui-même ses photos HEIC */}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
        {next && <button className="btn" type="button" disabled={busy} onClick={() => save(next.blob, close)}>{task.busy ? 'Envoi…' : 'Enregistrer la photo'}</button>}
        <button className={next ? 'quiet' : 'btn'} type="button" disabled={busy} onClick={() => input.current?.click()}>{reading ? 'Préparation…' : next || p.image ? 'Choisir une autre photo' : 'Choisir une photo'}</button>
        {!next && p.image && <button className="quiet" type="button" disabled={busy} onClick={() => save(null, close)}>Retirer la photo</button>}
        <small>Recadrée en carré et réduite avant l'envoi. Les clients la voient sur le site.</small>
      </>}
    </Sheet>
  )
}

/** Le lecteur et le dessin des codes QR ne sont chargés que sur cette fiche. */
function QrImage({ code, name }: { code: string; name: string }) {
  const [qr, setQr] = useState<{ size: number; d: string } | null>(null)
  useEffect(() => {
    let open = true
    void import('./qr').then(({ qrPath }) => { if (open) setQr(qrPath(code)) }).catch(() => undefined)
    return () => { open = false }
  }, [code])
  return qr && <svg viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`} role="img" aria-label={`Code QR de ${name}`} shapeRendering="crispEdges"><path d={qr.d} /></svg>
}

/** Présence sur le site vitrine : réglée sur le serveur, donc absente sans réseau ou si la boutique n'est pas en ligne. */
function SiteSwitch({ id }: { id: string }) {
  const [visible, setVisible] = useState<boolean | null>(null)
  const task = useTask()
  useEffect(() => {
    let open = true
    void loadVisibility(id).then((v) => { if (open) setVisible(v) }).catch(() => undefined)
    return () => { open = false }
  }, [id])
  if (visible === null) return null
  const change = (on: boolean) => {
    if (task.busy) return
    setVisible(on)
    void task.run(() => setVisibility(id, on)).then((done) => { if (!done) setVisible(!on) })
  }
  return (
    <div className="group">
      <Switch label="Visible sur le site" hint={task.error || (visible ? "Les clients voient l'article et son prix." : "L'article n'apparaît pas sur le site.")} checked={visible} onChange={change} />
    </div>
  )
}

function StockSheet({ product: p, onSave, onClose }: { product: Product; onSave: (delta: number, reason: 'restock' | 'adjustment') => Promise<void>; onClose: () => void }) {
  const [mode, setMode] = useState<'restock' | 'adjustment'>('restock')
  const [text, setText] = useState('')
  const [byPack, setByPack] = useState(true)
  const task = useTask()
  // Stock au moment de l'ouverture : une vente faite pendant la saisie reste déduite
  const [seen] = useState(p.quantity)
  const size = mode === 'restock' && byPack && p.pack_size ? p.pack_size : 1
  const typed = parseCount(text)
  const n = typed === null ? null : typed * size
  const delta = n === null ? 0 : mode === 'restock' ? n : n - seen
  const save = (close: () => void) => void task.run(async () => {
    if (n === null) throw new UserError('Quantité invalide')
    if (delta === 0) throw new UserError(mode === 'restock' ? 'Indiquez la quantité reçue' : 'Le stock est déjà à cette quantité')
    await onSave(delta, mode)
  }).then((done) => { if (done) close() })
  return (
    <Sheet label="Stock" onClose={onClose}>
      {(close) => <>
        <h1>Stock</h1>
        <p>{p.name} · {p.quantity} en stock</p>
        <Segmented label="Changement" value={mode} onChange={(m) => { setMode(m); setText('') }} options={{ restock: 'Réception', adjustment: 'Correction' }} />
        {mode === 'restock' && !!p.pack_size && <Segmented label="Compter" value={byPack ? 'pack' : 'piece'} onChange={(w) => { setByPack(w === 'pack'); setText('') }} options={{ pack: `Cartons de ${p.pack_size}`, piece: 'Pièces' }} />}
        <Form task={task} action="Enregistrer" onSubmit={() => save(close)}>
          <Field
            label={size > 1 ? 'Cartons reçus' : mode === 'restock' ? 'Quantité reçue' : 'Quantité réelle en stock'} inputMode="numeric" autoComplete="off" data-first value={text} onChange={(v) => setText(digits(v))}
            hint={delta !== 0 ? `Nouveau stock : ${p.quantity + delta} (${delta > 0 ? '+' : '−'}${Math.abs(delta)})` : mode === 'restock' ? "S'ajoute au stock actuel." : 'Remplace le stock actuel, par exemple après une casse.'}
          />
        </Form>
      </>}
    </Sheet>
  )
}

/** Ajout ou modification. Après un ajout, le formulaire reste ouvert pour enchaîner. */
export function ArticleEditor({ product, data, onSave }: { product: Product | null; data: ShopTables; onSave: (form: ArticleForm, original: { product: Product; cost: number | null } | null) => Promise<void> }) {
  // Valeurs de l'ouverture : seul ce qui est changé ici sera envoyé
  const [original] = useState(() => product && { product, cost: costOf(data, product.id) })
  const [form, setForm] = useState(() => (original ? formOf(original.product, original.cost) : emptyForm()))
  const top = useRef<HTMLDivElement>(null)
  const task = useTask()
  const set = (key: Exclude<keyof ArticleForm, 'packed'>) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const price = parsePrice(form.price), cost = parsePrice(form.cost)
  const margin = price !== null && cost !== null ? marginOf(price, cost) : null
  const size = parseCount(form.packSize), packPrice = parsePrice(form.packPrice)
  const each = size && packPrice !== null ? packPrice / size : null
  const food = ['food', 'general'].includes(readTrade(getSession()?.shop?.trade))
  const save = () => void task.run(() => onSave(form, original)).then((done) => {
    if (!done || original) return
    setForm(emptyForm(form.category))
    top.current?.querySelector('input')?.focus()
  })
  return <>
    <Header title={original ? 'Modifier' : 'Nouvel article'} subtitle={original?.product.name ?? 'Un code QR est créé pour chaque article'} back={original ? `#produit/${original.product.id}` : '#produits'} />
    <div ref={top}>
      <Form task={task} action={original ? 'Enregistrer' : "Ajouter l'article"} onSubmit={save}>
        <Field label="Nom *" maxLength={120} autoComplete="off" value={form.name} onChange={set('name')} />
        <Field label="Catégorie *" maxLength={60} autoComplete="off" list="categories" value={form.category} onChange={set('category')} hint="Choisissez dans la liste ou écrivez-en une nouvelle." />
        <datalist id="categories">{[...new Set([...DEFAULT_CATEGORIES, ...categoriesOf(data.products)])].map((c) => <option key={c} value={c} />)}</datalist>
        <Field label="Prix de vente (KMF) *" inputMode="decimal" autoComplete="off" value={form.price} onChange={(v) => set('price')(amount(v))} />
        <Field
          label="Prix d'achat (KMF)" inputMode="decimal" autoComplete="off" value={form.cost} onChange={(v) => set('cost')(amount(v))}
          hint={margin ? `Marge par unité : ${margin.amount < 0 ? '−\u00a0' : ''}${formatPrice(Math.abs(margin.amount))} KMF${percent(margin.rate)}` : 'Facultatif, visible des admins seulement.'}
        />
        <Switch label="Vendu aussi au carton" hint="Le stock reste compté en pièces." checked={form.packed} onChange={(packed) => setForm((f) => ({ ...f, packed }))} />
        {form.packed && <>
          <Field label="Pièces par carton *" inputMode="numeric" autoComplete="off" value={form.packSize} onChange={(v) => set('packSize')(digits(v))} />
          <Field
            label="Prix du carton (KMF) *" inputMode="decimal" autoComplete="off" value={form.packPrice} onChange={(v) => set('packPrice')(amount(v))}
            hint={each === null ? undefined : `Soit ${formatPrice(each)} KMF la pièce${price !== null && each > price ? ' : plus cher qu\'à la pièce' : ''}${cost !== null && each < cost ? " : moins que le prix d'achat" : ''}.`}
          />
        </>}
        {!original && <Field label="Quantité en stock, en pièces *" inputMode="numeric" autoComplete="off" value={form.quantity} onChange={(v) => set('quantity')(digits(v))} />}
        <Field label="Seuil d'alerte" inputMode="numeric" autoComplete="off" value={form.threshold} onChange={(v) => set('threshold')(digits(v))} hint="« Stock faible » s'affiche à partir de cette quantité." />
        {food && <Field label="Pour une fête de 100 invités" inputMode="decimal" autoComplete="off" value={form.feast} onChange={(v) => set('feast')(amount(v))} hint="Nombre de pièces à prévoir, pour « Préparer une fête » sur le site. Vide : pas proposé." />}
        <label>Description<textarea rows={3} maxLength={1000} value={form.description} onChange={(e) => set('description')(e.target.value)} /></label>
        {original && <small>Pour changer la quantité, touchez « Stock » dans la fiche.</small>}
      </Form>
    </div>
  </>
}
