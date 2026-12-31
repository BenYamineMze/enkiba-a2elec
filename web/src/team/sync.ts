import type { ShopDb } from './db'
import { TABLES } from './db'
import { select } from './http'
import type { Role, ShopInfo, TableName, Tables } from './model'

// Réception des changements du serveur, table par table (mêmes règles que l'app Android).

const PAGE = 500
const EPOCH = '1970-01-01T00:00:00+00:00'
const FIRST_ID = '00000000-0000-0000-0000-000000000000'
/** On relit un peu avant le curseur : une écriture lente peut arriver après une plus récente. */
const OVERLAP_MS = 2 * 60_000

const COLUMNS: Record<TableName, string> = {
  products: 'name,category,description,qr_code,price,quantity,initial_stock,low_stock_threshold',
  clients: 'firstname,lastname,address,phone,email',
  sales: 'seller_id,client_id,total_price,payment_method,has_negotiation,sale_date,source_quote_id,archived_at',
  sale_items: 'sale_id,product_id,product_name,quantity,list_price,unit_price,total_price,archived_at',
  sale_returns: 'sale_id,sale_item_id,product_id,quantity,refund_amount,created_by,created_at,archived_at',
  quotes: 'seller_id,client_id,status,total_price,valid_until,notes,converted_sale_id,created_at,archived_at',
  quote_items: 'quote_id,product_id,product_name,quantity,list_price,unit_price,total_price,archived_at',
}
/** Tables supprimées logiquement (les autres n'ont pas la colonne). */
const SOFT_DELETED: TableName[] = ['products', 'clients', 'sales', 'quotes']

export const columnsOf = (table: TableName) =>
  `id,updated_at,${COLUMNS[table]}${SOFT_DELETED.includes(table) ? ',deleted_at' : ''}`

/** Point de départ d'une synchro : le dernier horodatage reçu, moins le recouvrement. */
export function startFrom(cursor: string | undefined): string {
  if (!cursor) return EPOCH
  return new Date(Math.max(0, Date.parse(cursor) - OVERLAP_MS)).toISOString()
}

/**
 * Lignes après (horodatage, id). L'id départage les lignes écrites au même instant :
 * une clôture en modifie des centaines d'un coup, bien plus qu'une page.
 */
export const after = (ts: string, id: string) => `(updated_at.gt."${ts}",and(updated_at.eq."${ts}",id.gt."${id}"))`

type Fetch = <T extends TableName>(table: T, params: Record<string, string>) => Promise<Tables[T][]>

export async function pullTable<T extends TableName>(db: Pick<ShopDb, 'getMeta' | 'applyPage'>, shopId: string, table: T, fetchRows: Fetch = select as Fetch) {
  let ts = startFrom(await db.getMeta<string>(`cursor_${table}`))
  let id = FIRST_ID
  for (;;) {
    const rows = await fetchRows(table, {
      shop_id: `eq.${shopId}`, or: after(ts, id), select: columnsOf(table),
      order: 'updated_at.asc,id.asc', limit: String(PAGE),
    })
    const last = rows.at(-1)
    if (!last) return
    // Horodatage renvoyé tel quel : JavaScript perdrait les microsecondes
    ts = last.updated_at
    id = last.id
    await db.applyPage(table, rows, ts)
    if (rows.length < PAGE) return
  }
}

export type SyncResult =
  | { status: 'ok'; shop: ShopInfo; role: Role }
  /** Boutique suspendue ou supprimée, ou membre retiré : la session doit se fermer. */
  | { status: 'unavailable' }

export async function syncShop(db: ShopDb, userId: string, shopId: string): Promise<SyncResult> {
  const [shops, members, people] = await Promise.all([
    select<ShopInfo>('shops', { id: `eq.${shopId}`, deleted_at: 'is.null', suspended_at: 'is.null', select: 'id,name,address,phone,email' }),
    select<{ role: Role }>('shop_members', { shop_id: `eq.${shopId}`, user_id: `eq.${userId}`, select: 'role' }),
    select<{ id: string; username: string }>('profiles', { select: 'id,username' }),
  ])
  const shop = shops[0]
  const member = members[0]
  if (!shop || !member) return { status: 'unavailable' }
  await db.setMeta('people', Object.fromEntries(people.map((p) => [p.id, p.username])))
  for (const table of TABLES) await pullTable(db, shopId, table)
  await db.setMeta('synced_at', new Date().toISOString())
  return { status: 'ok', shop, role: member.role }
}
