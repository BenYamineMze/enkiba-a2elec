import { useState } from 'react'
import { formatPrice } from '../format'
import { addLine, needsConfirmation, discountRate, money, parsePrice, quantityOf, type CartLine } from './cart'
import { formatCompact } from './figures'
import { Icon } from './icons'
import type { Product } from './model'
import { filterProducts, levelOf, stockLabel, type StockTab } from './stock'
import { Header, ProductArt, Search, Segmented, Sheet, Stepper, useMore } from './ui'

/** Ligne d'article, commune aux produits et à la vente. */
export const ProductRow = ({ product: p, inCart, onOpen }: { product: Product; inCart: number; onOpen: () => void }) => (
  <li>
    <button type="button" onClick={onOpen}>
      <ProductArt product={p} />
      <span className="label"><b>{p.name}</b><small className={levelOf(p)}>{stockLabel(p)}</small></span>
      <span className="end"><strong>{formatPrice(p.price)}</strong>{inCart > 0 && <span className="chip">× {inCart}</span>}</span>
    </button>
  </li>
)

export function Products({ products, isAdmin, cart, onLabels, noCost = false }: { products: Product[]; isAdmin: boolean; cart: CartLine[]; onLabels: (list: Product[]) => void; /** Seulement les articles sans prix d'achat, depuis les statistiques. */ noCost?: boolean }) {
  const [tab, setTab] = useState<StockTab>('all')
  const [query, setQuery] = useState('')
  const list = filterProducts(products, tab, null, query)
  const [shown, more] = useMore(list, `${tab} ${query}`)
  const count = (level: string) => products.filter((p) => levelOf(p) === level).length
  const value = products.reduce((sum, p) => sum + p.price * p.quantity, 0)
  return (
    <>
      <Header title={noCost ? "Sans prix d'achat" : 'Produits'} back={noCost ? '#stats' : undefined} subtitle={`${products.length} article${products.length > 1 ? 's' : ''}${isAdmin ? ` · ${formatCompact(value, formatPrice)} KMF en stock` : ''}`}>
        <button className="square" type="button" aria-label="Étiquettes des codes QR" title="Étiquettes des codes QR" disabled={list.length === 0} onClick={() => onLabels(list)}><Icon name="qr" /></button>
        <a className="square" href="#inventaire" aria-label="Inventaire" title="Inventaire"><Icon name="checklist" /></a>
        {isAdmin && <a className="square add" href="#article/nouveau" aria-label="Nouvel article" title="Nouvel article"><Icon name="plus" size={24} /></a>}
      </Header>
      <Search value={query} onChange={setQuery} label="Nom, catégorie ou code QR" />
      <Segmented label="Stock" value={tab} onChange={setTab} options={{ all: 'Tous', low: `Faible · ${count('low')}`, out: `Rupture · ${count('out')}` }} />
      {list.length === 0 && <p className="none">{products.length === 0 ? noCost ? "Tous les articles ont un prix d'achat." : 'Aucun article dans le catalogue.' : query ? 'Aucun article ne correspond à la recherche.' : tab === 'out' ? 'Aucun article en rupture.' : 'Aucun article en stock faible.'}</p>}
      <ul className="rows">{shown.map((p) => <ProductRow key={p.id} product={p} inCart={quantityOf(cart, p.id)} onOpen={() => { location.hash = `produit/${p.id}` }} />)}</ul>
      {more}
    </>
  )
}

/** Fiche d'un article : quantité, prix négocié, ajout au panier. */
export function ItemSheet({ product: p, cart, onAdd, onClose }: { product: Product; cart: CartLine[]; onAdd: (lines: CartLine[], p: Product) => void; onClose: () => void }) {
  const left = Math.max(0, p.quantity - quantityOf(cart, p.id))
  const size = p.pack_size ?? 0
  const packs = size > 0 ? Math.floor(left / size) : 0
  // Un article réglé au carton se vend d'abord ainsi, s'il en reste un entier
  const [way, setWay] = useState<'pack' | 'piece'>(packs > 0 ? 'pack' : 'piece')
  const packed = way === 'pack'
  const list = packed ? p.pack_price ?? 0 : p.price
  const [quantity, setQuantity] = useState(1)
  const [deal, setDeal] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const price = deal === null ? list : parsePrice(deal)
  const change = (fn: () => void) => { fn(); setError(''); setConfirm(false) }
  const add = (close: () => void) => {
    if (price === null) { setError('Prix invalide'); return }
    if (needsConfirmation(list, price) && !confirm) { setConfirm(true); return }
    const result = addLine(cart, { productId: p.id, name: p.name, listPrice: list, unitPrice: price, quantity, ...(packed && { pack: size }) }, p.quantity)
    if ('error' in result) { setError(result.error); return }
    onAdd(result.lines, p)
    close()
  }
  return (
    <Sheet label={p.name} onClose={onClose}>
      {(close) => (
        <form className="item" onSubmit={(e) => { e.preventDefault(); add(close) }}>
          <header><ProductArt product={p} /><div><h1>{p.name}</h1><p className={levelOf(p)}>{stockLabel(p)}{left < p.quantity && ` · ${p.quantity - left} au panier`}</p></div></header>
          {p.description && <p className="about">{p.description}</p>}
          {packs > 0 && <Segmented label="Vendre" value={way} onChange={(w) => change(() => { setWay(w); setQuantity(1); setDeal(null) })} options={{ pack: `Carton de ${size}`, piece: 'À la pièce' }} />}
          <p className="line"><span>{packed ? 'Prix du carton' : 'Prix catalogue'}</span><b>{formatPrice(list)} KMF</b></p>
          {left > 0 && <>
            <div className="line"><span>Quantité</span><Stepper name={packed ? 'carton' : 'article'} value={quantity} max={packed ? packs : left} onChange={(n) => change(() => setQuantity(n))} /></div>
            {deal === null
              ? <button className="quiet" type="button" onClick={() => change(() => setDeal(String(list).replace('.', ',')))}>Négocier le prix</button>
              : <PriceField packed={packed} value={deal} onChange={(v) => change(() => setDeal(v))} onReset={() => change(() => setDeal(null))} />}
          </>}
          {error && <p className="error" role="alert">{error}</p>}
          {confirm && price !== null && <p className="notice" role="alert">Remise de {Math.round(discountRate(list, price) * 100)} % sur le prix catalogue. Touchez à nouveau pour confirmer.</p>}
          {left > 0
            ? <button className="btn">{confirm ? 'Confirmer la remise' : 'Ajouter'} · {formatPrice(money((price ?? 0) * quantity))} KMF</button>
            : <p className="notice">{p.quantity > 0 ? 'Tout le stock est déjà dans le panier.' : 'Cet article est en rupture de stock.'}</p>}
        </form>
      )}
    </Sheet>
  )
}

export const PriceField = ({ value, packed, onChange, onReset }: { value: string; /** Prix d'un carton. */ packed: boolean; onChange: (v: string) => void; onReset: () => void }) => (
  <div className="field">
    <label>{packed ? 'Prix du carton négocié (KMF)' : 'Prix unitaire négocié (KMF)'}<input inputMode="decimal" autoFocus value={value} onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value.replace(/[^\d,.]/g, ''))} /></label>
    <button className="quiet" type="button" onClick={onReset}>Revenir au prix catalogue</button>
  </div>
)
