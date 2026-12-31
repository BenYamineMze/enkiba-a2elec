import { useRef, useState } from 'react'
import { formatPrice } from '../format'
import { cartTotal, discountRate, itemCount, lineTotal, needsConfirmation, parsePrice, quantityOf, setPrice, setQuantity, type CartLine } from './cart'
import type { Product } from './model'
import type { ClientInput } from './outbox'
import { Icon } from './icons'
import { PriceField, ProductRow } from './Products'
import { Scanner } from './Scanner'
import { categoriesOf, filterProducts } from './stock'
import { Header, Search, Segmented, Sheet, Stepper, useMore } from './ui'

export type Payment = 'espece' | 'virement'
type Submit = (payment: Payment, client: ClientInput | null) => Promise<void>

export function Sell({ products, cart, onCart, onOpen, onSubmit }: {
  products: Product[]; cart: CartLine[]; onCart: (lines: CartLine[]) => void; onOpen: (p: Product) => void; onSubmit: Submit
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [scanning, setScanning] = useState(false)
  const list = filterProducts(products, 'all', category, query)
  const [shown, more] = useMore(list, `${category} ${query}`)
  const count = itemCount(cart)
  return (
    <>
      <Header title="Nouvelle vente" back="#" />
      <div className="finder">
        <Search value={query} onChange={setQuery} label="Rechercher un article" />
        <button className="square" type="button" aria-label="Scanner un code QR" onClick={() => setScanning(true)}><Icon name="scan" /></button>
      </div>
      <div className="pills" role="group" aria-label="Catégorie">
        {[null, ...categoriesOf(products)].map((c) => <button key={c ?? ''} type="button" aria-pressed={c === category} onClick={() => setCategory(c)}>{c ?? 'Tout'}</button>)}
      </div>
      {list.length === 0 && <p className="none">{products.length === 0 ? 'Aucun article dans le catalogue.' : 'Aucun article ne correspond à la recherche.'}</p>}
      <ul className="rows">{shown.map((p) => <ProductRow key={p.id} product={p} inCart={quantityOf(cart, p.id)} onOpen={() => onOpen(p)} />)}</ul>
      {more}
      {count > 0 && (
        <button className="cartbar" type="button" onClick={() => setCheckout(true)}>
          <span><small>Panier · {count} article{count > 1 ? 's' : ''}</small><b>{formatPrice(cartTotal(cart))} KMF</b></span>
          <span className="btn">Encaisser</span>
        </button>
      )}
      {scanning && <Scanner products={products} onClose={() => setScanning(false)} onFound={(p) => { setScanning(false); onOpen(p) }} />}
      {checkout && count > 0 && <Checkout products={products} cart={cart} onCart={onCart} onSubmit={onSubmit} onClose={() => setCheckout(false)} />}
    </>
  )
}

const NOBODY: ClientInput = { lastname: '', firstname: '', phone: '', address: '', email: '' }

function Checkout({ products, cart, onCart, onSubmit, onClose }: { products: Product[]; cart: CartLine[]; onCart: (l: CartLine[]) => void; onSubmit: Submit; onClose: () => void }) {
  const [payment, setPayment] = useState<Payment>('espece')
  const [client, setClient] = useState<ClientInput | null>(null)
  const [deal, setDeal] = useState<CartLine | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Deux touches rapprochées ne font jamais deux ventes
  const busy = useRef(false)
  const stockOf = (l: CartLine) => products.find((p) => p.id === l.productId)?.quantity ?? l.quantity
  const submit = async () => {
    if (busy.current) return
    if (client && !client.lastname.trim()) { setError('Le nom du client est obligatoire'); return }
    busy.current = true
    setSaving(true)
    try { await onSubmit(payment, client) } catch {
      setError("La vente n'a pas pu être enregistrée sur cet appareil. Le panier est gardé : réessayez.")
      busy.current = false
      setSaving(false)
    }
  }
  const field = (key: keyof ClientInput, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>{label}<input {...props} autoComplete="off" value={client![key]} onChange={(e) => { setClient({ ...client!, [key]: e.target.value }); setError('') }} /></label>
  )
  return (
    <Sheet label="Encaisser la vente" onClose={onClose}>
      {() => deal
        ? <Deal line={deal} onDone={(price) => { if (price !== null) onCart(setPrice(cart, deal, price)); setDeal(null) }} />
        : (
          <form className="pay" onSubmit={(e) => { e.preventDefault(); void submit() }}>
            <h1>Encaisser la vente</h1>
            <ul className="group">
              {cart.map((l) => (
                <li key={`${l.productId} ${l.unitPrice}`} className="cartline">
                  <span className="label">
                    <b>{l.name}</b>
                    <small>{formatPrice(l.unitPrice)}{l.unitPrice !== l.listPrice && <> <s>{formatPrice(l.listPrice)}</s></>} · {formatPrice(lineTotal(l))} KMF</small>
                    <button className="link" type="button" aria-label={`Négocier le prix de ${l.name}`} onClick={() => setDeal(l)}>{l.unitPrice === l.listPrice ? 'Négocier' : 'Modifier le prix'}</button>
                  </span>
                  <Stepper name={l.name} value={l.quantity} min={0} max={Math.max(l.quantity, stockOf(l))} onChange={(n) => onCart(setQuantity(cart, l, n, Math.max(l.quantity, stockOf(l))))} />
                </li>
              ))}
            </ul>
            <p className="line total"><span>Total</span><b>{formatPrice(cartTotal(cart))} KMF</b></p>
            <Segmented label="Paiement" value={payment} onChange={setPayment} options={{ espece: 'Espèces', virement: 'Virement' }} />
            {client
              ? (
                <fieldset className="client">
                  <legend>Client</legend>
                  {field('lastname', 'Nom', { required: true })}{field('firstname', 'Prénom')}
                  {field('phone', 'Téléphone', { type: 'tel' })}{field('address', 'Adresse')}{field('email', 'E-mail', { type: 'email' })}
                  <button className="quiet" type="button" onClick={() => { setClient(null); setError('') }}>Vente sans client</button>
                </fieldset>
              )
              : <button className="quiet" type="button" onClick={() => setClient(NOBODY)}>Ajouter un client (pour la facture)</button>}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" disabled={saving}>Encaisser {formatPrice(cartTotal(cart))} KMF</button>
          </form>
        )}
    </Sheet>
  )
}

/** Négocier une ligne du panier ; `null` : rien ne change. */
function Deal({ line, onDone }: { line: CartLine; onDone: (price: number | null) => void }) {
  const [text, setText] = useState(String(line.unitPrice).replace('.', ','))
  const [confirm, setConfirm] = useState(false)
  const price = parsePrice(text)
  return (
    <form className="pay" onSubmit={(e) => {
      e.preventDefault()
      if (price === null) return
      if (needsConfirmation(line.listPrice, price) && !confirm) setConfirm(true)
      else onDone(price)
    }}>
      <h1>Négocier : {line.name}</h1>
      <p>Prix catalogue {formatPrice(line.listPrice)} KMF · quantité {line.quantity}</p>
      <PriceField value={text} onChange={(v) => { setText(v); setConfirm(false) }} onReset={() => onDone(line.listPrice)} />
      {confirm && price !== null && <p className="notice" role="alert">Remise de {Math.round(discountRate(line.listPrice, price) * 100)} % sur le prix catalogue. Touchez à nouveau pour confirmer.</p>}
      <button className="btn" disabled={price === null}>{confirm ? 'Confirmer la remise' : 'Appliquer'}</button>
      <button className="quiet" type="button" onClick={() => onDone(null)}>Annuler</button>
    </form>
  )
}
