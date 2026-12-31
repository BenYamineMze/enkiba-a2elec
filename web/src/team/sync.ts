import type { ShopDb } from './db'
import { TABLES } from './db'
import { HttpError, request, select } from './http'
import type { People, Person, Role, ShopInfo, TableName, Tables } from './model'
import type { Send } from './outbox'

// Envoi de ce qui a été écrit ici, puis réception des changements du serveur, table par table
// (mêmes règles que l'app Android).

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
  chat_messages: 'sender_id,body,created_at',
}
/** Tables supprimées logiquement (les autres n'ont pas la colonne). */
const SOFT_DELETED: TableName[] = ['products', 'clients', 'sales', 'quotes', 'chat_messages']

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

const post = ({ path, method, body }: Send) =>
  request<null>(`rest/v1/${path}`, { method, body: JSON.stringify(body), headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' } })

/** Refus définitif de cette écriture, à distinguer d'une panne ou d'une session terminée. */
const refused = (e: unknown): e is HttpError =>
  e instanceof HttpError && e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status)

/**
 * Envoie la file dans l'ordre. Les identifiants sont créés ici et le serveur ignore les doublons :
 * renvoyer une écriture dont la réponse s'est perdue ne compte pas la vente deux fois.
 * Une panne arrête tout (rien n'est reçu ensuite) ; un refus garde l'écriture et passe à la suivante.
 */
export async function pushPending(db: Pick<ShopDb, 'pending' | 'settle' | 'markRejected' | 'undo'>, retryRefused = true, send: (s: Send) => Promise<unknown> = post) {
  for (const entry of await db.pending()) {
    if (entry.error && !retryRefused) continue
    try {
      for (const step of entry.send) {
        await send(step).catch((e: unknown) => { if (!step.optional || !refused(e)) throw e })
      }
    } catch (e) {
      if (!refused(e)) throw e
      // Un devis ne donne qu'une vente : la première arrivée au serveur (même règle que l'app Android)
      if (e.status === 409 && entry.kind === 'sale' && entry.edit && e.message.includes('sales_source_quote_uniq')) { await db.undo(entry); continue }
      await db.markRejected(entry, `${e.status} ${e.message}`.slice(0, 300))
      continue
    }
    await db.settle(entry)
  }
}

const CHAT_DAYS = 90

/** Discussion seule, écran ouvert : bien plus léger qu'une synchro complète. */
export async function syncChat(db: ShopDb, shopId: string) {
  await pushPending(db, false)
  await pullTable(db, shopId, 'chat_messages')
}

export type SyncResult =
  | { status: 'ok'; shop: ShopInfo; role: Role; me?: Person }
  /** Boutique suspendue ou supprimée, ou membre retiré : la session doit se fermer. */
  | { status: 'unavailable' }

export async function syncShop(db: ShopDb, userId: string, shopId: string): Promise<SyncResult> {
  const [shops, members, people] = await Promise.all([
    select<ShopInfo>('shops', { id: `eq.${shopId}`, deleted_at: 'is.null', suspended_at: 'is.null', select: 'id,name,address,phone,email' }),
    select<{ role: Role }>('shop_members', { shop_id: `eq.${shopId}`, user_id: `eq.${userId}`, select: 'role' }),
    select<{ id: string; username: string; lastname: string }>('profiles', { select: 'id,username,lastname' }),
  ])
  const shop = shops[0]
  const member = members[0]
  if (!shop || !member) return { status: 'unavailable' }
  const team: People = Object.fromEntries(people.map(({ id, username, lastname }) => [id, { username, lastname }]))
  await db.setMeta('team', team)
  await pushPending(db)
  for (const table of TABLES) await pullTable(db, shopId, table)
  await db.purgeChat(Date.now() - CHAT_DAYS * 24 * 3600_000)
  await db.setMeta('synced_at', new Date().toISOString())
  return { status: 'ok', shop, role: member.role, me: team[userId] }
}
