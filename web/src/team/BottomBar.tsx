import { Icon, type IconName } from './icons'

export type Tab = 'accueil' | 'produits' | 'vendre' | 'historique' | 'stats'

const TABS: { tab: Tab; label: string; icon: IconName; full: IconName }[] = [
  { tab: 'accueil', label: 'Accueil', icon: 'home', full: 'homeFull' },
  { tab: 'produits', label: 'Produits', icon: 'box', full: 'boxFull' },
  { tab: 'historique', label: 'Historique', icon: 'receipt', full: 'receiptFull' },
  { tab: 'stats', label: 'Stats', icon: 'chart', full: 'chartFull' },
]

/** « Vendre » reste au centre, même pour un vendeur qui n'a pas l'onglet Stats. */
export function BottomBar({ tab, isAdmin, cartCount }: { tab: Tab; isAdmin: boolean; cartCount: number }) {
  const link = (t: (typeof TABS)[number]) => (
    <a key={t.tab} href={t.tab === 'accueil' ? '#' : `#${t.tab}`} aria-current={t.tab === tab ? 'page' : undefined}>
      <span className="pip"><Icon name={t.tab === tab ? t.full : t.icon} /></span>{t.label}
    </a>
  )
  return (
    <nav className="bar" aria-label="Navigation">
      <div>{TABS.slice(0, 2).map(link)}</div>
      <a className="sell" href="#vendre" aria-label={cartCount > 0 ? `Vente en cours : ${cartCount} au panier` : 'Nouvelle vente'} aria-current={tab === 'vendre' ? 'page' : undefined}>
        <span><Icon name="cart" size={27} />{cartCount > 0 && <i>{cartCount}</i>}</span>Vendre
      </a>
      <div>{TABS.slice(2, isAdmin ? 4 : 3).map(link)}</div>
    </nav>
  )
}
