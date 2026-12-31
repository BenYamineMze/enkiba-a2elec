import { useEffect, useState } from 'react'
import { fetchShops, fetchStorefront, type Shop, type Storefront } from './api'
import { initials } from './format'
import { Gradients } from './Drawing'
import { ShopPage } from './ShopPage'

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; value: T }

function useLoad<T>(load: (signal: AbortSignal) => Promise<T>): [Load<T>, () => void] {
  const [result, setResult] = useState<Load<T>>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    setResult({ state: 'loading' })
    load(abort.signal).then(
      (value) => { if (!abort.signal.aborted) setResult({ state: 'ready', value }) },
      () => { if (!abort.signal.aborted) setResult({ state: 'error' }) },
    )
    return () => abort.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load est stable pour une adresse donnée
  }, [attempt])
  return [result, () => setAttempt((n) => n + 1)]
}

/** /a2elec : la boutique ; / : les boutiques en ligne. */
export function App() {
  const slug = decodeSlug(location.pathname)
  return <><Gradients />{slug ? <ShopLoader slug={slug} /> : <Shops />}</>
}

function decodeSlug(path: string): string {
  const first = path.split('/').find(Boolean) ?? ''
  try { return decodeURIComponent(first).toLowerCase() } catch { return first }
}

const Offline = ({ retry }: { retry: () => void }) => (
  <main className="plain">
    <h2>Connexion impossible</h2>
    <p>La boutique n'a pas pu être chargée. Vérifiez votre connexion internet.</p>
    <button className="btn" type="button" onClick={retry}>Réessayer</button>
  </main>
)

function ShopLoader({ slug }: { slug: string }) {
  const [shop, retry] = useLoad<Storefront | null>((signal) => fetchStorefront(slug, signal))
  if (shop.state === 'loading') return <main className="wrap" aria-busy="true" aria-label="Chargement"><div className="hero" /><div className="grid">{[0, 1, 2, 3].map((i) => <div key={i} className="wait" />)}</div></main>
  if (shop.state === 'error') return <Offline retry={retry} />
  if (!shop.value) return (
    <main className="plain">
      <h2>Boutique introuvable</h2>
      <p>Cette adresse ne correspond à aucune boutique en ligne pour le moment.</p>
      <a className="btn" href="/">Voir les boutiques</a>
    </main>
  )
  return <ShopPage {...shop.value} />
}

function Shops() {
  const [shops, retry] = useLoad<Pick<Shop, 'name' | 'slug'>[]>(fetchShops)
  if (shops.state === 'loading') return <main className="plain" aria-busy="true"><p>Chargement…</p></main>
  if (shops.state === 'error') return <Offline retry={retry} />
  return (
    <main className="plain">
      <img src="/favicon.svg" width="72" height="72" alt="Enkiba" />
      <h2>Les boutiques</h2>
      {shops.value.length === 0 && <p>Aucune boutique en ligne pour le moment.</p>}
      <div className="shops">
        {shops.value.map((s) => <a key={s.slug} href={`/${s.slug}`}><span className="mono">{initials(s.name)}</span>{s.name}</a>)}
      </div>
    </main>
  )
}
