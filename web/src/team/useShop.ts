import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ShopDb } from './db'
import { computeHome, type HomeData } from './figures'
import { NetworkError } from './http'
import type { ChatMessage, People } from './model'
import { withPending, type Entry, type ShopTables } from './outbox'
import { patchSession, setSession, type Session } from './session'
import { syncChat, syncShop } from './sync'

export type SyncState = 'syncing' | 'synced' | 'offline' | 'error'
export const SYNC_LABELS: Record<SyncState, string> = {
  syncing: 'en cours', synced: 'à jour', offline: 'hors ligne', error: 'à réessayer',
}

const MIN_GAP_MS = 30_000
const EVERY_MS = 2 * 60_000

export interface ShopState {
  /** Copie locale et écritures en attente réunies ; null avant la première lecture. */
  data: ShopTables | null
  home: HomeData | null
  people: People
  /** Écritures pas encore reçues par le serveur. */
  pending: Entry[]
  /** Messages des autres membres pas encore lus sur cet appareil. */
  unread: number
  sync: SyncState
  /** false tant que cet appareil n'a jamais reçu les données de la boutique. */
  ready: boolean
  refresh: () => void
  /** Enregistre sur l'appareil, affiche, puis envoie dès que possible. Rejette si l'appareil n'a pas pu écrire. */
  write: (entry: Entry) => Promise<void>
  refreshChat: () => Promise<void>
  markChatRead: () => void
  /** Devis dont la vente faite ici a été annulée : un autre appareil les avait déjà convertis. */
  undone: string[]
  forgetUndone: () => void
}

const time = (iso: string) => Date.parse(iso)

/** Copie locale de la boutique ouverte : lue tout de suite, puis mise à jour dès qu'il y a du réseau. */
export function useShop(session: Session, onUnavailable: () => void): ShopState {
  const { userId, role } = session
  const shopId = session.shop!.id
  const db = useRef<Promise<ShopDb> | null>(null)
  const last = useRef(0)
  const running = useRef(false)
  const again = useRef(false)
  const loads = useRef(0)
  // Gardée à part : cette fonction change à chaque affichage et rouvrirait la boutique, donc relancerait une synchro, sans fin
  const unavailable = useRef(onUnavailable)
  useEffect(() => { unavailable.current = onUnavailable })
  const [tables, setTables] = useState<ShopTables | null>(null)
  const [undone, setUndone] = useState<string[]>([])
  const [pending, setPending] = useState<Entry[]>([])
  const [people, setPeople] = useState<People>({})
  const [readAt, setReadAt] = useState(0)
  const [sync, setSync] = useState<SyncState>('syncing')
  const [ready, setReady] = useState(false)

  const load = useCallback(async () => {
    const mine = db.current
    if (!mine) return
    const turn = ++loads.current
    const d = await mine
    // La file d'abord : une écriture envoyée entre deux lectures est vue deux fois plutôt que zéro
    const waiting = await d.pending()
    const [products, clients, sales, sale_items, sale_returns, chat_messages, quotes, quote_items, names, syncedAt, chatRead, cancelled] = await Promise.all([
      d.all('products'), d.all('clients'), d.all('sales'), d.all('sale_items'), d.all('sale_returns'), d.all('chat_messages'), d.all('quotes'), d.all('quote_items'),
      d.getMeta<People>('team'), d.getMeta<string>('synced_at'), d.getMeta<number>('chat_read'), d.getMeta<string[]>('undone'),
    ])
    // Une lecture plus récente a démarré entre-temps : elle seule compte
    if (db.current !== mine || turn !== loads.current) return
    setTables({ products, clients, sales, sale_items, sale_returns, chat_messages, quotes, quote_items })
    setUndone(cancelled ?? [])
    setPending(waiting)
    setPeople(names ?? {})
    setReadAt((r) => Math.max(r, chatRead ?? 0))
    setReady(syncedAt !== undefined)
  }, [])

  const locked = useCallback(<T,>(job: () => Promise<T>): Promise<T> =>
    // Un seul onglet synchronise à la fois
    navigator.locks ? navigator.locks.request(`enkiba-sync-${shopId}`, job) as Promise<T> : job(), [shopId])

  const run = useCallback(async (force: boolean) => {
    const mine = db.current
    if (!mine) return
    // Demandée pendant une synchro (une vente vient d'être faite) : on en refait une juste après
    if (running.current) { again.current ||= force; return }
    if (!force && Date.now() - last.current < MIN_GAP_MS) return
    running.current = true
    try {
      do {
        again.current = false
        setSync('syncing')
        try {
          const d = await mine
          const result = await locked(() => syncShop(d, userId, shopId))
          if (db.current !== mine) return
          if (result.status === 'unavailable') { unavailable.current(); setSession(null); return }
          // Nom, coordonnées et rôle suivent le serveur (nommé admin, repassé vendeur)
          const { shop, role, me } = result
          patchSession({ shop, role, ...(me && { firstName: me.username, lastName: me.lastname }) })
          last.current = Date.now()
          setSync('synced')
        } catch (e) {
          if (db.current === mine) setSync(e instanceof NetworkError ? 'offline' : 'error')
        }
        // Même interrompue, la synchro a pu envoyer ou recevoir une partie des changements
        if (db.current === mine) await load().catch(() => undefined)
      } while (again.current && db.current === mine)
    } finally {
      if (db.current === mine) running.current = false
    }
  }, [load, locked, shopId, userId])

  useEffect(() => {
    // `db.current` identifie l'ouverture en cours : une synchro d'avant la fermeture est ignorée
    running.current = false
    again.current = false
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
  }, [load, run, shopId, userId])

  const write = useCallback(async (entry: Entry) => {
    const mine = db.current
    if (!mine) throw new Error('boutique fermée')
    await (await mine).enqueue(entry)
    // Enregistrée : un souci d'affichage ne doit plus passer pour un échec
    await load().catch(() => undefined)
    void run(true)
  }, [load, run])

  const refreshChat = useCallback(async () => {
    const mine = db.current
    if (!mine || running.current) return
    try {
      const d = await mine
      await locked(() => syncChat(d, shopId))
      if (db.current === mine) await load()
    } catch { /* la synchro complète dira si le réseau manque */ }
  }, [load, locked, shopId])

  const data = useMemo(() => tables && withPending(tables, pending), [tables, pending])
  const home = useMemo(
    () => data && computeHome({ products: data.products, sales: data.sales, returns: data.sale_returns, quotes: data.quotes }, role === 'admin' ? null : userId),
    [data, role, userId])

  // Heure du serveur seulement : l'horloge de l'appareil peut avancer et masquer des messages
  const received = tables?.chat_messages
  const unread = useMemo(() => (received ?? []).filter((m) => m.sender_id !== userId && time(m.created_at) > readAt).length, [received, readAt, userId])
  const markChatRead = useCallback(() => {
    const newest = (received ?? []).reduce((max: number, m: ChatMessage) => (m.sender_id === userId ? max : Math.max(max, time(m.created_at))), 0)
    if (newest <= readAt) return
    setReadAt(newest)
    void db.current?.then((d) => d.setMeta('chat_read', newest)).catch(() => undefined)
  }, [received, readAt, userId])

  const forgetUndone = useCallback(() => {
    setUndone([])
    void db.current?.then((d) => d.setMeta('undone', [])).catch(() => undefined)
  }, [])

  return { data, home, people, pending, unread, sync, ready, refresh: () => void run(true), write, refreshChat, markChatRead, undone, forgetUndone }
}
