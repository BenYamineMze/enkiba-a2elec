import { useEffect, useState } from 'react'
import { initials } from '../format'
import { fetchMemberships, logout, openShop } from './auth'
import { NetworkError } from './http'
import { Icon } from './icons'
import type { Membership } from './model'

/** Compte membre de plusieurs boutiques : laquelle ouvrir ? */
export function ShopChoice({ userId }: { userId: string }) {
  const [shops, setShops] = useState<Membership[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    setError('')
    fetchMemberships(userId).then(
      (list) => { if (current) setShops(list) },
      (e: unknown) => { if (current) setError(e instanceof NetworkError ? 'Pas de connexion internet.' : 'Les boutiques n\'ont pas pu être chargées.') },
    )
    return () => { current = false }
  }, [userId, attempt])
  return (
    <main className="door">
      <h1>Votre boutique</h1>
      <p>Choisissez celle que vous voulez ouvrir.</p>
      {error && <><p className="error" role="alert">{error}</p><button className="btn" type="button" onClick={() => setAttempt(attempt + 1)}>Réessayer</button></>}
      {!shops && !error && <p role="status">Chargement…</p>}
      {shops?.length === 0 && <p>Aucune boutique active pour ce compte.</p>}
      <ul className="group">
        {shops?.map((m) => (
          <li key={m.shop.id}>
            <button type="button" onClick={() => openShop(m)}>
              <span className="badge mint">{initials(m.shop.name)}</span>
              <span className="label">{m.shop.name}</span>
              <small>{m.role === 'admin' ? 'Admin' : 'Vendeur'}</small>
              <Icon name="chevron" size={20} />
            </button>
          </li>
        ))}
      </ul>
      <button className="quiet" type="button" onClick={() => void logout()}>Se déconnecter</button>
    </main>
  )
}
