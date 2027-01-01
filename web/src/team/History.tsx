import { useMemo, useState } from 'react'
import { formatPrice } from '../format'
import { inCartons } from '../packs'
import { cartLine, refundOf } from './cart'
import { byDay, nameOf, returnedOf, searchSales, visibleSales, type NetSale } from './days'
import { paymentLabel, saleMoment, shortRef } from './figures'
import { Icon } from './icons'
import type { People, Sale, SaleItem, SaleReturn } from './model'
import type { Entry, ShopTables } from './outbox'
import { QuoteList } from './QuoteScreens'
import { clientName } from './quotes'
import { Header, Search, Segmented, Sheet, Stepper, leaveTo, useMore } from './ui'

/** Ventes pas encore reçues par le serveur. */
const waitingSales = (pending: Entry[]) => new Set(pending.flatMap((e) => e.rows.sales?.map((s) => s.id) ?? []))

/** Ligne de vente, commune à l'accueil et à l'historique. */
export const SaleRow = ({ sale: s, seller, waiting }: { sale: NetSale; seller?: string; waiting: boolean }) => (
  <li>
    <a href={`#vente/${s.id}`}>
      <span className={`badge ${s.payment_method === 'espece' ? 'mint' : 'sky'}`}><Icon name={s.payment_method === 'espece' ? 'cash' : 'bank'} size={21} /></span>
      <span className="label">
        <b>Vente #{shortRef(s.id)}</b>
        <small>{[paymentLabel(s.payment_method), saleMoment(s.sale_date), seller, s.has_negotiation && 'négocié', s.refunded > 0 && `retour ${formatPrice(s.refunded)}`].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="end"><strong>{formatPrice(s.total_price - s.refunded)}</strong>{waiting && <span className="chip wait">À envoyer</span>}</span>
    </a>
  </li>
)

interface ListProps { data: ShopTables; pending: Entry[]; people: People; sellerId: string | null }

/** Ventes et devis ; l'onglet ouvert est dans l'adresse (#historique, #devis). */
export function History({ tab, ...list }: ListProps & { tab: 'historique' | 'devis' }) {
  const all = list.sellerId === null
  return (
    <>
      <Header title="Historique" subtitle={tab === 'devis' ? (all ? 'Tous les devis de la boutique' : 'Mes devis') : all ? 'Toutes les ventes de la boutique' : 'Mes ventes'} />
      <Segmented label="Historique" value={tab} onChange={leaveTo} options={{ historique: 'Ventes', devis: 'Devis' }} />
      {tab === 'devis' ? <QuoteList {...list} /> : <SaleList {...list} />}
    </>
  )
}

function SaleList({ data, pending, people, sellerId }: ListProps) {
  const [query, setQuery] = useState('')
  const sales = useMemo(() => visibleSales(data.sales, data.sale_returns, sellerId), [data, sellerId])
  const clients = useMemo(() => new Map(data.clients.map((c) => [c.id, clientName(c)])), [data])
  const found = searchSales(sales, query, people, clients)
  const [shown, more] = useMore(found, query)
  // Le total d'un jour compte toutes ses ventes, même celles pas encore affichées
  const totals = new Map(byDay(found, (s) => s.sale_date).map((g) => [g.label, g.items.reduce((sum, s) => sum + s.total_price - s.refunded, 0)]))
  const waiting = waitingSales(pending)
  return (
    <>
      <Search value={query} onChange={setQuery} label="Référence, vendeur ou client" />
      {found.length === 0 && <p className="none">{sales.length === 0 ? "Aucune vente pour l'instant." : 'Aucune vente ne correspond à la recherche.'}</p>}
      {byDay(shown, (s) => s.sale_date).map((g) => (
        <section key={g.label}>
          <h2 className="day">{g.label}<small>{formatPrice(totals.get(g.label) ?? 0)} KMF</small></h2>
          <ul className="sales">{g.items.map((s) => <SaleRow key={s.id} sale={s} seller={sellerId === null ? nameOf(people, s.seller_id) : undefined} waiting={waiting.has(s.id)} />)}</ul>
        </section>
      ))}
      {more}
    </>
  )
}

export function SaleDetail({ id, data, pending, people, sellerId, onReturn, onShare }: {
  id: string; data: ShopTables; pending: Entry[]; people: People; sellerId: string | null; onReturn: (item: SaleItem, quantity: number) => Promise<void>; onShare: (s: Sale) => void
}) {
  const [giveBack, setGiveBack] = useState<SaleItem | null>(null)
  const sale = visibleSales(data.sales, data.sale_returns, sellerId).find((s) => s.id === id)
  if (!sale) {
    return <><Header title="Vente" back="#historique" /><p className="none">Cette vente n'est plus sur cet appareil. Elle a pu être archivée par une clôture.</p></>
  }
  const items = data.sale_items.filter((i) => i.sale_id === id)
  const client = data.clients.find((c) => c.id === sale.client_id)
  const refusal = pending.find((e) => e.error && e.rows.sales?.some((s) => s.id === id))
  const returnsOf = (i: SaleItem) => data.sale_returns.filter((r) => r.sale_item_id === i.id)
  const left = giveBack ? giveBack.quantity - returnedOf(giveBack, data.sale_returns) : 0
  return (
    <>
      <Header title={`Vente #${shortRef(id)}`} back="#historique" />
      {waitingSales(pending).has(id) && (
        <p className="notice" role="status">{refusal ? `Refusée par le serveur, gardée sur cet appareil (${refusal.error}).` : 'Enregistrée sur cet appareil. Elle partira dès que possible.'}</p>
      )}
      <section className="recap">
        <p>Montant encaissé</p>
        <p className="amount">{formatPrice(sale.total_price - sale.refunded)} <small>KMF</small></p>
        {sale.refunded > 0 && <p>Total {formatPrice(sale.total_price)} · remboursé {formatPrice(sale.refunded)}</p>}
        <dl>
          <div><dt>Paiement</dt><dd>{paymentLabel(sale.payment_method)}</dd></div>
          <div><dt>Date</dt><dd>{saleMoment(sale.sale_date)}</dd></div>
          <div><dt>Client</dt><dd>{clientName(client) || '—'}</dd></div>
          <div><dt>Vendeur</dt><dd>{nameOf(people, sale.seller_id)}</dd></div>
        </dl>
      </section>
      <section>
        <h2>Articles</h2>
        <ul className="sales">
          {items.map((i) => {
            const returned = returnedOf(i, data.sale_returns)
            const kept = i.quantity - returned
            const l = cartLine(i)
            return (
              <li key={i.id} className="sold">
                <span className="label">
                  <b>{i.product_name}</b>
                  <small>
                    {l.pack ? `${inCartons(kept, l.pack)} · ${formatPrice(l.unitPrice)} le carton` : `${kept} × ${formatPrice(l.unitPrice)}`}
                    {l.unitPrice !== l.listPrice && <> <s>{formatPrice(l.listPrice)}</s></>}{returned > 0 && ` · ${returned} retourné${returned > 1 ? 's' : ''}`}
                  </small>
                </span>
                <span className="end">
                  <strong>{formatPrice(i.total_price - returnsOf(i).reduce((sum, r) => sum + r.refund_amount, 0))}</strong>
                  {kept > 0 && <button className="link" type="button" aria-label={`Retour : ${i.product_name}`} onClick={() => setGiveBack(i)}>Retour</button>}
                </span>
              </li>
            )
          })}
        </ul>
      </section>
      <button className="btn" type="button" disabled={items.length === 0} onClick={() => onShare(sale)}>Facture PDF et partage</button>
      {giveBack && <ReturnSheet item={giveBack} returns={returnsOf(giveBack)} max={left} onConfirm={(n) => onReturn(giveBack, n)} onClose={() => setGiveBack(null)} />}
    </>
  )
}

function ReturnSheet({ item, returns, max, onConfirm, onClose }: { item: SaleItem; returns: SaleReturn[]; max: number; onConfirm: (n: number) => Promise<void>; onClose: () => void }) {
  const [n, setN] = useState(1)
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')
  const size = item.pack_size ?? 0
  const packs = size > 0 ? Math.floor(max / size) : 0
  const [way, setWay] = useState<'pack' | 'piece'>(packs > 0 ? 'pack' : 'piece')
  const packed = way === 'pack' && packs > 0
  const quantity = packed ? Math.min(n, packs) * size : Math.min(n, max)
  return (
    <Sheet label={`Retour : ${item.product_name}`} onClose={onClose}>
      {(close) => (
        <form className="pay" onSubmit={(e) => {
          e.preventDefault()
          if (state === 'saving' || quantity < 1) return
          setState('saving')
          onConfirm(quantity).then(close, () => setState('failed'))
        }}>
          <h1>Retour : {item.product_name}</h1>
          {packs > 0 && <Segmented label="Retour" value={way} onChange={(w) => { setWay(w); setN(1) }} options={{ pack: `Carton de ${size}`, piece: 'À la pièce' }} />}
          <div className="line"><span>Quantité rendue (sur {packed ? packs : max})</span><Stepper name={packed ? 'carton' : 'article'} value={packed ? quantity / size : quantity} max={packed ? packs : max} onChange={setN} /></div>
          <p className="line total"><span>À rembourser</span><b>{formatPrice(refundOf(item, quantity, returns))} KMF</b></p>
          <p>L'article est remis en stock. La vente d'origine n'est pas modifiée.</p>
          {state === 'failed' && <p className="error" role="alert">Le retour n'a pas pu être enregistré. Réessayez.</p>}
          <button className="btn" disabled={state === 'saving' || quantity < 1}>Confirmer le retour</button>
        </form>
      )}
    </Sheet>
  )
}
