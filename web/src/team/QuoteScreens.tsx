import { useState } from 'react'
import { formatPrice } from '../format'
import { cartons } from '../packs'
import { cartLine } from './cart'
import { byDay, nameOf } from './days'
import { saleMoment, shortRef } from './figures'
import { Icon } from './icons'
import type { People, Quote } from './model'
import type { Entry, QuoteEdit, ShopTables } from './outbox'
import { QUOTE_STATES, clientName, conversionWarnings, isConvertible, isExpired, quoteRef, searchQuotes, shortDate, stateOf, visibleQuotes, type QuoteState } from './quotes'
import type { Payment } from './Sell'
import { Confirm, Header, Search, Segmented, Sheet, useMore, useTask } from './ui'

/** Devis touchés par une écriture pas encore reçue par le serveur. */
const waitingQuotes = (pending: Entry[]) => new Map(pending.flatMap((e) =>
  [...(e.rows.quotes?.map((q) => q.id) ?? []), ...(e.edit ? [e.edit.id] : [])].map((id) => [id, e.error] as const)))

const StateChip = ({ quote }: { quote: Quote }) => {
  const { label, tone } = QUOTE_STATES[stateOf(quote)]
  return <span className={`chip ${tone}`}>{label}</span>
}

const FILTERS: (QuoteState | null)[] = [null, 'draft', 'accepted', 'converted', 'expired', 'rejected']

/** Onglet « Devis » de l'historique. */
export function QuoteList({ data, pending, people, sellerId }: { data: ShopTables; pending: Entry[]; people: People; sellerId: string | null }) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState<QuoteState | null>(null)
  const quotes = visibleQuotes(data.quotes, sellerId)
  const clients = new Map(data.clients.map((c) => [c.id, clientName(c)]))
  const found = searchQuotes(quotes, state, query, clients)
  const [shown, more] = useMore(found, `${state} ${query}`)
  const waiting = waitingQuotes(pending)
  return (
    <>
      <Search value={query} onChange={setQuery} label="Référence ou client" />
      <div className="pills" role="group" aria-label="Statut">
        {FILTERS.map((f) => <button key={f ?? ''} type="button" aria-pressed={f === state} onClick={() => setState(f)}>{f ? QUOTE_STATES[f].label : 'Tous'}</button>)}
      </div>
      {found.length === 0 && <p className="none">{quotes.length === 0 ? 'Aucun devis. Pour en établir un, remplissez le panier dans « Vendre », puis choisissez « Devis ».' : 'Aucun devis ne correspond à la recherche.'}</p>}
      {byDay(shown, (q) => q.created_at).map((g) => (
        <section key={g.label}>
          <h2 className="day">{g.label}</h2>
          <ul className="sales">
            {g.items.map((q) => (
              <li key={q.id}>
                <a href={`#devis/${q.id}`}>
                  <span className={`badge ${QUOTE_STATES[stateOf(q)].tone}`}><Icon name="quote" size={21} /></span>
                  <span className="label">
                    <b>{(q.client_id && clients.get(q.client_id)) || 'Sans client'}</b>
                    <small>{[quoteRef(q.id), saleMoment(q.created_at), sellerId === null && nameOf(people, q.seller_id)].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span className="end"><strong>{formatPrice(q.total_price)}</strong>{waiting.has(q.id) ? <span className="chip wait">À envoyer</span> : <StateChip quote={q} />}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {more}
    </>
  )
}

export function QuoteDetail({ id, data, pending, people, sellerId, onShare, onEdit, onConvert }: {
  id: string; data: ShopTables; pending: Entry[]; people: People; sellerId: string | null
  onShare: (q: Quote) => void; onEdit: (q: Quote, change: QuoteEdit['change'], message: string) => Promise<void>; onConvert: (q: Quote, payment: Payment) => Promise<void>
}) {
  const [open, setOpen] = useState<'convert' | 'delete' | null>(null)
  const task = useTask()
  const quote = visibleQuotes(data.quotes, sellerId).find((q) => q.id === id)
  if (!quote) return <><Header title="Devis" back="#devis" /><p className="none">Ce devis n'est plus sur cet appareil. Il a pu être supprimé, ou archivé par une clôture.</p></>
  const items = data.quote_items.filter((i) => i.quote_id === id)
  const client = data.clients.find((c) => c.id === quote.client_id)
  const waiting = waitingQuotes(pending)
  const refusal = waiting.get(id)
  const sale = data.sales.find((s) => s.id === quote.converted_sale_id && (sellerId === null || s.seller_id === sellerId))
  const mark = (status: 'accepted' | 'rejected', label: string) => void task.run(() => onEdit(quote, { status }, `Devis marqué ${label}`))
  return (
    <>
      <Header title={`Devis ${shortRef(id)}`} back="#devis" />
      {waiting.has(id) && (
        <p className="notice" role="status">{refusal ? `Refusé par le serveur, gardé sur cet appareil (${refusal}).` : 'Enregistré sur cet appareil. Il partira dès que possible.'}</p>
      )}
      <section className={`recap ${QUOTE_STATES[stateOf(quote)].tone}`}>
        <p className="line"><span>Total du devis</span><b>{QUOTE_STATES[stateOf(quote)].label}</b></p>
        <p className="amount">{formatPrice(quote.total_price)} <small>KMF</small></p>
        <dl>
          <div><dt>Client</dt><dd>{clientName(client) || '—'}</dd></div>
          <div><dt>Établi par</dt><dd>{nameOf(people, quote.seller_id)}</dd></div>
          <div><dt>Date</dt><dd>{saleMoment(quote.created_at)}</dd></div>
          <div><dt>{isExpired(quote) ? 'Expiré le' : "Valable jusqu'au"}</dt><dd>{quote.valid_until ? shortDate(quote.valid_until) : '—'}</dd></div>
          {client?.phone && <div><dt>Téléphone</dt><dd><a href={`tel:${client.phone.replace(/[^\d+]/g, '')}`}>{client.phone}</a></dd></div>}
        </dl>
      </section>
      {sale && <a className="entry" href={`#vente/${sale.id}`}><span className="badge mint"><Icon name="receipt" /></span><span className="label"><b>Vente #{shortRef(sale.id)}</b><small>Issue de ce devis</small></span><Icon name="chevron" size={20} /></a>}
      <section>
        <h2>Articles</h2>
        <ul className="sales">
          {items.map((i) => {
            const l = cartLine(i)
            return (
              <li key={i.id} className="sold">
                <span className="label"><b>{i.product_name}</b><small>{l.pack ? cartons(l.quantity, l.pack) : l.quantity} × {formatPrice(l.unitPrice)}{l.unitPrice !== l.listPrice && <> <s>{formatPrice(l.listPrice)}</s></>}</small></span>
                <span className="end"><strong>{formatPrice(i.total_price)}</strong></span>
              </li>
            )
          })}
        </ul>
      </section>
      {isConvertible(quote) && <button className="btn" type="button" disabled={items.length === 0} onClick={() => setOpen('convert')}>Convertir en vente</button>}
      <button className={isConvertible(quote) ? 'entry' : 'btn'} type="button" disabled={items.length === 0} onClick={() => onShare(quote)}>
        {isConvertible(quote) ? <><span className="badge sky"><Icon name="share" /></span><span className="label"><b>PDF et partage</b><small>WhatsApp, impression, enregistrement</small></span><Icon name="chevron" size={20} /></> : 'PDF et partage'}
      </button>
      {task.error && <p className="error" role="alert">{task.error}</p>}
      {quote.status !== 'converted' && (
        <div className="choices">
          <button type="button" disabled={task.busy || quote.status === 'accepted'} onClick={() => mark('accepted', 'accepté')}>Accepté</button>
          <button type="button" disabled={task.busy || quote.status === 'rejected'} onClick={() => mark('rejected', 'refusé')}>Refusé</button>
          <button className="red" type="button" disabled={task.busy} onClick={() => setOpen('delete')}>Supprimer</button>
        </div>
      )}
      {open === 'convert' && <ConvertSheet quote={quote} warnings={conversionWarnings(quote, items, data.products)} onConfirm={(p) => onConvert(quote, p)} onClose={() => setOpen(null)} />}
      {open === 'delete' && (
        <Confirm
          question={{
            title: 'Supprimer ce devis ?', text: 'Il disparaîtra de la liste sur tous les appareils.', action: 'Supprimer', danger: true,
            job: () => onEdit(quote, { deleted_at: new Date().toISOString() }, 'Devis supprimé'),
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}

function ConvertSheet({ quote, warnings, onConfirm, onClose }: { quote: Quote; warnings: string[]; onConfirm: (p: Payment) => Promise<void>; onClose: () => void }) {
  const [payment, setPayment] = useState<Payment>('espece')
  const task = useTask()
  return (
    <Sheet label="Convertir en vente" onClose={onClose}>
      {() => (
        <form className="pay" onSubmit={(e) => { e.preventDefault(); void task.run(() => onConfirm(payment)) }}>
          <h1>Convertir en vente</h1>
          {warnings.length > 0 && <ul className="notice list">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          <p className="line total"><span>Total</span><b>{formatPrice(quote.total_price)} KMF</b></p>
          <Segmented label="Paiement" value={payment} onChange={setPayment} options={{ espece: 'Espèces', virement: 'Virement' }} />
          <p>Les prix du devis sont gardés. Le stock baisse comme pour une vente.</p>
          {task.error && <p className="error" role="alert">{task.error}</p>}
          <button className="btn" disabled={task.busy}>{warnings.length > 0 ? 'Convertir quand même' : `Encaisser ${formatPrice(quote.total_price)} KMF`}</button>
        </form>
      )}
    </Sheet>
  )
}
