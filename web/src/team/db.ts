import type { TableName, Tables } from './model'

// Copie locale d'une boutique (IndexedDB). Une base par compte et par boutique :
// les données de deux boutiques ne se mélangent jamais sur le même appareil.

export const TABLES: TableName[] = ['products', 'clients', 'sales', 'sale_items', 'sale_returns', 'quotes', 'quote_items']
const VERSION = 1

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

  close() { this.idb.close() }
}

export const deleteShopData = (userId: string, shopId: string) =>
  wait(indexedDB.deleteDatabase(nameOf(userId, shopId))).then(() => undefined)
