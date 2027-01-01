import { formatPrice } from '../format'
import { nameOf } from './days'
import { cashShare, changeVsYesterday, formatCompact, type HomeData } from './figures'
import { SaleRow } from './History'
import { Icon, type IconName } from './icons'
import { describePending } from './outbox'
import type { Pwa } from './pwa'
import type { Session } from './session'
import { SYNC_LABELS, type ShopState } from './useShop'
import { firstName, userInitials } from './user'

const today = () => {
  const text = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function Home({ session, shop, pwa, onMenu }: { session: Session; shop: ShopState; pwa: Pwa; onMenu: () => void }) {
  const isAdmin = session.role === 'admin'
  const name = firstName(session)
  return (
    <>
      <header className="hello">
        <div>
          <p>{today()}</p>
          <h1>{name ? `Bonjour, ${name}` : 'Bonjour'}</h1>
          <p className="at"><span className="chip">{isAdmin ? 'Admin' : 'Vendeur'}</span>{session.shop!.name}</p>
        </div>
        <button className={`square ${shop.sync}`} type="button" onClick={shop.refresh} aria-label={`Synchroniser : ${SYNC_LABELS[shop.sync]}`}>
          <Icon name="sync" /><i />
        </button>
        <button className="square me" type="button" onClick={onMenu} aria-label="Menu utilisateur">{userInitials(session)}</button>
      </header>
      {(shop.sync === 'offline' || shop.sync === 'error') && shop.ready && shop.pending.length === 0 && (
        <p className="notice" role="status">
          {shop.sync === 'offline' ? 'Hors ligne : chiffres de la dernière synchronisation.' : 'La mise à jour a échoué. Touchez la double flèche pour réessayer.'}
        </p>
      )}
      {shop.pending.length > 0 && (
        <p className="notice" role="status">
          {shop.pending.some((e) => e.error)
            ? `Refusé par le serveur, gardé sur cet appareil : ${describePending(shop.pending.filter((e) => e.error))}. Prévenez l'administrateur.`
            : `${shop.sync === 'offline' ? 'Hors ligne. ' : ''}À envoyer : ${describePending(shop.pending)}. Tout est gardé sur cet appareil.`}
        </p>
      )}
      {pwa.install === 'ios' && (
        <button className="notice" type="button" onClick={onMenu}>
          <span>Installez Enkiba sur l'écran d'accueil pour l'ouvrir même sans réseau.</span><Icon name="chevron" size={20} />
        </button>
      )}
      {shop.ready && shop.home
        ? <Figures data={shop.home} shop={shop} isAdmin={isAdmin} />
        : shop.sync === 'syncing'
          ? <div className="empty" role="status"><span className="spin" /><p>Première synchronisation de la boutique…</p></div>
          : (
            <div className="empty">
              <p>{shop.sync === 'offline' ? 'Une connexion internet est nécessaire la première fois.' : 'Les données n\'ont pas pu être chargées.'}</p>
              <button className="btn" type="button" onClick={shop.refresh}>Réessayer</button>
            </div>
          )}
    </>
  )
}

function Figures({ data, shop, isAdmin }: { data: HomeData; shop: ShopState; isAdmin: boolean }) {
  const share = cashShare(data)
  const change = changeVsYesterday(data)
  const waiting = new Set(shop.pending.flatMap((e) => e.rows.sales?.map((s) => s.id) ?? []))
  return (
    <>
      <section className="today">
        <div className={`ring${data.net > 0 ? ' on' : ''}`} style={{ '--p': `${share * 100}%` } as React.CSSProperties}>
          <div><b>{data.net > 0 ? `${Math.round(share * 100)} %` : '—'}</b><small>en espèces</small></div>
        </div>
        <div>
          <p>Encaissé aujourd'hui</p>
          <p className="amount">{formatPrice(data.net)} <small>KMF</small></p>
          <p className="split"><i className="dot cash" />Espèces {formatPrice(data.cash)}</p>
          <p className="split"><i className="dot" />Virement {formatPrice(data.transfer)}</p>
          {change !== null && <span className={`chip${change < 0 ? ' down' : ''}`}>{change >= 0 ? '+' : ''}{change} % vs hier</span>}
        </div>
      </section>
      <section className="tiles">
        <Tile tone="mint" icon="till" value={String(data.salesCount)} label="Ventes du jour" />
        <Tile tone="peach" icon="boxAlert" value={String(data.lowStock)} label="Stock faible" />
        <a href="#devis"><Tile tone="sky" icon="quote" value={String(data.openQuotes)} label="Devis en cours" /></a>
        {isAdmin
          ? <Tile tone="lav" icon="wallet" value={formatCompact(data.stockValue, formatPrice)} label="Valeur du stock (KMF)" />
          : <Tile tone="lav" icon="boxFull" value={String(data.products)} label="Articles en catalogue" />}
      </section>
      <a className="entry" href="#discussion">
        <span className="badge sky"><Icon name="chat" /></span>
        <span className="label"><b>Discussion de l'équipe</b><small>{shop.unread === 0 ? 'Aucun nouveau message' : shop.unread === 1 ? '1 nouveau message' : `${shop.unread} nouveaux messages`}</small></span>
        {shop.unread > 0 ? <span className="count">{shop.unread > 99 ? '99+' : shop.unread}</span> : <Icon name="chevron" size={20} />}
      </a>
      <section>
        <h2>{isAdmin ? 'Dernières ventes' : 'Mes dernières ventes'}</h2>
        {data.recent.length === 0 && <p className="none">Aucune vente pour l'instant.</p>}
        <ul className="sales">
          {data.recent.map((s) => <SaleRow key={s.id} sale={s} seller={isAdmin ? nameOf(shop.people, s.seller_id) : undefined} waiting={waiting.has(s.id)} />)}
        </ul>
      </section>
    </>
  )
}

const Tile = ({ tone, icon, value, label }: { tone: string; icon: IconName; value: string; label: string }) => (
  <div className={`tile ${tone}`}><span><Icon name={icon} size={20} /></span><b>{value}</b>{label}</div>
)
