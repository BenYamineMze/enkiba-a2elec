import type { TableName, Tables } from './model'
import { editQuote, type Entry } from './outbox'

// Copie locale d'une boutique (IndexedDB). Une base par compte et par boutique :
// les données de deux boutiques ne se mélangent jamais sur le même appareil.

export const TABLES: TableName[] = ['products', 'clients', 'sales', 'sale_items', 'sale_returns', 'quotes', 'quote_items', 'chat_messages']
const VERSION = 2

const wait = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
const finished = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onabort = tx.onerror = () => reject(tx.error)
})

const nameOf = (userId: string, shopId: string) => `enkiba-${userId}-${shopId}`

export class ShopDb {
  private constructor(private readonly idb: IDBDatabase) {}

  static async open(userId: string, shopId: string): Promise<ShopDb> {
    const req = indexedDB.open(nameOf(userId, shopId), VERSION)
    req.onupgradeneeded = () => {
      for (const t of TABLES) if (!req.result.objectStoreNames.contains(t)) req.result.createObjectStore(t, { keyPath: 'id' })
      // Écritures faites ici et pas encore reçues par le serveur, dans l'ordre
      if (!req.result.objectStoreNames.contains('outbox')) req.result.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true })
      if (!req.result.objectStoreNames.contains('meta')) req.result.createObjectStore('meta')
    }
    const idb = await wait(req)
    // Une version plus récente ou une déconnexion dans un autre onglet : on libère la base
    idb.onversionchange = () => idb.close()
    return new ShopDb(idb)
  }

  all<T extends TableName>(table: T): Promise<Tables[T][]> {
    return wait(this.idb.transaction(table).objectStore(table).getAll() as IDBRequest<Tables[T][]>)
  }

  getMeta<T>(key: string): Promise<T | undefined> {
    return wait(this.idb.transaction('meta').objectStore('meta').get(key) as IDBRequest<T | undefined>)
  }

  setMeta(key: string, value: unknown): Promise<void> {
    const tx = this.idb.transaction('meta', 'readwrite')
    tx.objectStore('meta').put(value, key)
    return finished(tx)
  }

  /** Applique une page reçue et son curseur ensemble : une coupure ne laisse jamais l'un sans l'autre. */
  applyPage<T extends TableName>(table: T, rows: Tables[T][], cursor: string): Promise<void> {
    const tx = this.idb.transaction([table, 'meta'], 'readwrite')
    const store = tx.objectStore(table)
    for (const row of rows) {
      // Archivée par une clôture ou supprimée : inutile sur l'appareil
      if (row.archived_at || row.deleted_at) store.delete(row.id)
      else store.put(row)
    }
    tx.objectStore('meta').put(cursor, `cursor_${table}`)
    return finished(tx)
  }

  /** Ce qui attend d'être envoyé, du plus ancien au plus récent. */
  pending(): Promise<Entry[]> {
    return wait(this.idb.transaction('outbox').objectStore('outbox').getAll() as IDBRequest<Entry[]>)
  }

  /** Rendue seulement quand l'écriture est sur le disque : la vente peut alors être annoncée comme enregistrée. */
  enqueue(entry: Entry): Promise<void> {
    const tx = this.idb.transaction('outbox', 'readwrite', { durability: 'strict' })
    tx.objectStore('outbox').add(entry)
    return finished(tx)
  }

  /** Refus du serveur : l'écriture reste dans la file, avec la raison. */
  markRejected(entry: Entry, error: string): Promise<void> {
    const tx = this.idb.transaction('outbox', 'readwrite')
    tx.objectStore('outbox').put({ ...entry, error })
    return finished(tx)
  }

  /** Devis déjà converti ailleurs : cette vente en double est retirée, et l'écran le dira (`undone`). */
  async undo(entry: Entry): Promise<void> {
    const tx = this.idb.transaction(['outbox', 'meta'], 'readwrite')
    const done = finished(tx)
    done.catch(() => undefined)
    const meta = tx.objectStore('meta')
    const undone = (await wait(meta.get('undone') as IDBRequest<string[] | undefined>)) ?? []
    meta.put([...undone, entry.edit!.id], 'undone')
    tx.objectStore('outbox').delete(entry.seq!)
    return done
  }

  /** Le serveur a tout reçu : l'écriture quitte la file et rejoint la copie locale, en une seule transaction. */
  async settle(entry: Entry): Promise<void> {
    const tx = this.idb.transaction([...TABLES, 'outbox'], 'readwrite')
    const done = finished(tx)
    done.catch(() => undefined) // l'erreur est rendue plus bas
    const products = tx.objectStore('products')
    for (const move of entry.stock) {
      // Mouvement déjà reçu du serveur : la quantité en tient déjà compte
      if (await wait(tx.objectStore(move.table).getKey(move.ref)) !== undefined) continue
      const product = await wait(products.get(move.product_id) as IDBRequest<Tables['products'] | undefined>)
      if (product) products.put({ ...product, quantity: product.quantity + move.delta })
    }
    for (const table of TABLES) for (const row of entry.rows[table] ?? []) tx.objectStore(table).put(row)
    if (entry.edit) {
      const quotes = tx.objectStore('quotes')
      const quote = await wait(quotes.get(entry.edit.id) as IDBRequest<Tables['quotes'] | undefined>)
      const edited = quote && editQuote(quote, entry.edit)
      if (edited?.deleted_at) quotes.delete(edited.id)
      else if (edited) quotes.put(edited)
    }
    if (entry.retract) tx.objectStore('chat_messages').delete(entry.retract)
    tx.objectStore('outbox').delete(entry.seq!)
    return done
  }

  /** Même durée de conservation que le serveur. */
  async purgeChat(before: number): Promise<void> {
    const old = (await this.all('chat_messages')).filter((m) => Date.parse(m.created_at) < before)
    if (old.length === 0) return
    const tx = this.idb.transaction('chat_messages', 'readwrite')
    for (const m of old) tx.objectStore('chat_messages').delete(m.id)
    return finished(tx)
  }

  close() { this.idb.close() }
}

/**
 * Retire de l'appareil les boutiques de ce compte, sauf celles où il reste une écriture
 * à envoyer : elle partira à la prochaine connexion de ce compte.
 */
export async function deleteAccountData(userId: string) {
  const prefix = `enkiba-${userId}-`
  for (const { name } of await indexedDB.databases()) {
    if (!name?.startsWith(prefix)) continue
    const db = await ShopDb.open(userId, name.slice(prefix.length))
    const empty = (await db.pending()).length === 0
    db.close()
    if (empty) await wait(indexedDB.deleteDatabase(name))
  }
}
