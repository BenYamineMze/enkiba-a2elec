import { useCallback, useEffect, useRef, useState } from 'react'
import { ShopDb } from './db'
import { computeHome, type HomeData } from './figures'
import { NetworkError } from './http'
import { patchSession, setSession, type Session } from './session'
import { syncShop } from './sync'

export type SyncState = 'syncing' | 'synced' | 'offline' | 'error'
export const SYNC_LABELS: Record<SyncState, string> = {
  syncing: 'en cours', synced: 'à jour', offline: 'hors ligne', error: 'à réessayer',
}

const MIN_GAP_MS = 30_000
const EVERY_MS = 2 * 60_000

export interface ShopState {
  home: HomeData | null
  people: Record<string, string>
  sync: SyncState
  /** false tant que cet appareil n'a jamais reçu les données de la boutique. */
  ready: boolean
  refresh: () => void
}

/** Copie locale de la boutique ouverte : lue tout de suite, puis mise à jour dès qu'il y a du réseau. */
export function useShop(session: Session, onUnavailable: () => void): ShopState {
  const { userId, role } = session
  const shopId = session.shop!.id
  const db = useRef<Promise<ShopDb> | null>(null)
  const last = useRef(0)
  const running = useRef(false)
  const [home, setHome] = useState<HomeData | null>(null)
  const [people, setPeople] = useState<Record<string, string>>({})
  const [sync, setSync] = useState<SyncState>('syncing')
  const [ready, setReady] = useState(false)

  const load = useCallback(async () => {
    const mine = db.current
    if (!mine) return
    const d = await mine
    const [products, sales, returns, quotes, names, syncedAt] = await Promise.all([
      d.all('products'), d.all('sales'), d.all('sale_returns'), d.all('quotes'),
      d.getMeta<Record<string, string>>('people'), d.getMeta<string>('synced_at'),
    ])
    if (db.current !== mine) return
    setHome(computeHome({ products, sales, returns, quotes }, role === 'admin' ? null : userId))
    setPeople(names ?? {})
    setReady(syncedAt !== undefined)
  }, [role, userId])

  const run = useCallback(async (force: boolean) => {
    const mine = db.current
    if (!mine || running.current || (!force && Date.now() - last.current < MIN_GAP_MS)) return
    running.current = true
    setSync('syncing')
    try {
      const d = await mine
      const job = () => syncShop(d, userId, shopId)
      // Un seul onglet synchronise à la fois
      const result = await (navigator.locks ? navigator.locks.request(`enkiba-sync-${shopId}`, job) : job())
      if (db.current !== mine) return
      if (result.status === 'unavailable') { onUnavailable(); setSession(null); return }
      // Coordonnées et rôle suivent le serveur (nommé admin, repassé vendeur)
      patchSession({ shop: result.shop, role: result.role })
      last.current = Date.now()
      setSync('synced')
    } catch (e) {
      if (db.current === mine) setSync(e instanceof NetworkError ? 'offline' : 'error')
    } finally {
      if (db.current === mine) {
        running.current = false
        // Même interrompue, la synchro a pu recevoir une partie des changements
        await load().catch(() => undefined)
      }
    }
  }, [load, onUnavailable, shopId, userId])

  useEffect(() => {
    // `db.current` identifie l'ouverture en cours : une synchro d'avant la fermeture est ignorée
    running.current = false
    const opened = ShopDb.open(userId, shopId)
    db.current = opened
    void load().catch(() => undefined).then(() => run(true))
    void navigator.storage?.persist?.()
    const wake = () => { if (document.visibilityState === 'visible') void run(false) }
    const online = () => void run(true)
    const offline = () => setSync('offline')
    const timer = setInterval(wake, EVERY_MS)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      db.current = null
      clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
      void opened.then((d) => d.close()).catch(() => undefined)
    }
    // Le rôle peut changer en cours de route : il ne rouvre pas la base
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, shopId])

  useEffect(() => { if (db.current) void load().catch(() => undefined) }, [load])

  return { home, people, sync, ready, refresh: () => void run(true) }
}
