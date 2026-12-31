import { cartTotal, lineTotal, money, type CartLine } from './cart'
import type { ChatMessage, Client, Product, Sale, SaleItem, SaleReturn, TableName, Tables } from './model'

// File d'envoi : tout ce qui est écrit sur l'appareil y entre d'abord, avec ou sans réseau.

/** Une requête à envoyer telle quelle au serveur. */
export interface Send {
  path: string
  method: 'POST' | 'PATCH'
  body: unknown
  /** Journal : son refus ne doit pas faire croire que la vente est refusée. */
  optional?: true
}

export type Rows = { [T in TableName]?: Tables[T][] }

export interface Entry {
  /** Donné par la base locale : l'ordre d'envoi. */
  seq?: number
  kind: 'sale' | 'return' | 'message' | 'retract'
  /** Lignes affichées tout de suite, comme si le serveur les avait déjà. */
  rows: Rows
  /** Effet sur le stock affiché. `ref` : la ligne qui le cause ; une fois reçue du serveur, l'effet y est déjà compté. */
  stock: { product_id: string; delta: number; table: 'sale_items' | 'sale_returns'; ref: string }[]
  /** Message retiré. */
  retract?: string
  send: Send[]
  /** Refus du serveur, s'il y en a eu un. */
  error?: string
}

export interface Author { userId: string; shopId: string }
export interface ClientInput { lastname: string; firstname: string; phone: string; address: string; email: string }

const newId = () => crypto.randomUUID()

/** Journal des opérations, lu par l'onglet « Opérations » de l'app Android. */
const audit = (who: Author, now: string, productId: string, operation: string, before: string, after: string) => ({
  id: newId(), shop_id: who.shopId, user_id: who.userId, entity: 'product', entity_id: productId,
  operation, old_value: before, new_value: after, created_at: now,
})

/** Vente à enregistrer. Le stock n'est jamais envoyé : le serveur le calcule à l'arrivée des lignes. */
export function saleEntry(who: Author, cart: CartLine[], products: Product[], payment: 'espece' | 'virement', buyer: ClientInput | null, date = new Date()): { id: string; entry: Entry } {
  const now = date.toISOString()
  const base = { shop_id: who.shopId }
  const client: Client | null = buyer && {
    id: newId(), updated_at: now, lastname: buyer.lastname.trim(), firstname: buyer.firstname.trim(),
    address: buyer.address.trim(), phone: buyer.phone.trim(), email: buyer.email.trim(),
  }
  const id = newId()
  const left = new Map(products.map((p) => [p.id, p.quantity]))
  const log: ReturnType<typeof audit>[] = []
  const items: SaleItem[] = cart.map((l) => {
    // Prix catalogue du moment : il a pu changer depuis l'ajout au panier
    const list = products.find((p) => p.id === l.productId)?.price ?? l.listPrice
    const stock = left.get(l.productId)
    if (stock !== undefined) {
      left.set(l.productId, stock - l.quantity)
      const deal = list !== l.unitPrice ? ` (Négocié: ${Math.round(list)} -> ${Math.round(l.unitPrice)})` : ''
      log.push(audit(who, now, l.productId, `Vente${deal}`, `Stock: ${stock}`, `Stock: ${stock - l.quantity}`))
    }
    return {
      id: newId(), updated_at: now, sale_id: id, product_id: l.productId, product_name: l.name,
      quantity: l.quantity, list_price: list, unit_price: l.unitPrice, total_price: lineTotal(l),
    }
  })
  const sale: Sale = {
    id, updated_at: now, seller_id: who.userId, client_id: client?.id ?? null, total_price: cartTotal(cart),
    payment_method: payment, has_negotiation: items.some((i) => i.list_price !== i.unit_price), sale_date: now, source_quote_id: null,
  }
  const send: Send[] = []
  // L'heure de modification est posée par le serveur
  const row = <T extends object>(r: T) => ({ ...r, ...base, updated_at: undefined })
  if (client) send.push({ path: 'clients', method: 'POST', body: row(client) })
  send.push({ path: 'sales', method: 'POST', body: row(sale) }, { path: 'sale_items', method: 'POST', body: items.map(row) })
  if (log.length > 0) send.push({ path: 'audit_log', method: 'POST', body: log, optional: true })
  return {
    id,
    entry: {
      kind: 'sale', send,
      rows: { sales: [sale], sale_items: items, ...(client && { clients: [client] }) },
      stock: items.map((i) => ({ product_id: i.product_id, delta: -i.quantity, table: 'sale_items', ref: i.id })),
    },
  }
}

/** Retour d'articles : la vente reste intacte, l'article revient en stock. */
export function returnEntry(who: Author, item: SaleItem, quantity: number, stock: number, date = new Date()): Entry {
  const now = date.toISOString()
  const back: SaleReturn = {
    id: newId(), updated_at: now, sale_id: item.sale_id, sale_item_id: item.id, product_id: item.product_id,
    quantity, refund_amount: money(quantity * item.unit_price), created_by: who.userId, created_at: now,
  }
  return {
    kind: 'return',
    rows: { sale_returns: [back] },
    stock: [{ product_id: item.product_id, delta: quantity, table: 'sale_returns', ref: back.id }],
    send: [
      { path: 'sale_returns', method: 'POST', body: { ...back, shop_id: who.shopId, updated_at: undefined } },
      { path: 'audit_log', method: 'POST', body: audit(who, now, item.product_id, 'RETOUR CLIENT', `Stock: ${stock}`, `Stock: ${stock + quantity} (remboursé ${Math.round(back.refund_amount)} KMF)`), optional: true },
    ],
  }
}

export const MESSAGE_MAX = 2000

export function messageEntry(who: Author, text: string, date = new Date()): Entry | null {
  const body = text.trim().slice(0, MESSAGE_MAX)
  if (!body) return null
  const now = date.toISOString()
  const message: ChatMessage = { id: newId(), updated_at: now, sender_id: who.userId, body, created_at: now }
  return {
    kind: 'message', rows: { chat_messages: [message] }, stock: [],
    // La date d'envoi est posée par le serveur
    send: [{ path: 'chat_messages', method: 'POST', body: { id: message.id, shop_id: who.shopId, sender_id: who.userId, body } }],
  }
}

export const retractEntry = (id: string, date = new Date()): Entry => ({
  kind: 'retract', rows: {}, stock: [], retract: id,
  send: [{ path: `chat_messages?id=eq.${id}`, method: 'PATCH', body: { deleted_at: date.toISOString() } }],
})

export interface ShopTables {
  products: Product[]; clients: Client[]; sales: Sale[]; sale_items: SaleItem[]; sale_returns: SaleReturn[]; chat_messages: ChatMessage[]
}

/** Ce que l'écran montre : la copie du serveur, plus ce qui attend d'être envoyé. */
export function withPending(tables: ShopTables, entries: Entry[]): ShopTables {
  if (entries.length === 0) return tables
  const out = { ...tables }
  const merge = <T extends keyof ShopTables>(table: T) => {
    const added = entries.flatMap((e) => (e.rows[table] ?? []) as ShopTables[T][number][])
    if (added.length === 0) return
    const known = new Set(tables[table].map((r) => r.id))
    out[table] = [...tables[table], ...added.filter((r) => !known.has(r.id))] as ShopTables[T]
  }
  for (const t of ['clients', 'sales', 'sale_items', 'sale_returns', 'chat_messages'] as const) merge(t)

  const received = { sale_items: new Set(tables.sale_items.map((r) => r.id)), sale_returns: new Set(tables.sale_returns.map((r) => r.id)) }
  const moved = new Map<string, number>()
  for (const m of entries.flatMap((e) => e.stock)) {
    if (!received[m.table].has(m.ref)) moved.set(m.product_id, (moved.get(m.product_id) ?? 0) + m.delta)
  }
  if (moved.size > 0) out.products = tables.products.map((p) => (moved.has(p.id) ? { ...p, quantity: p.quantity + moved.get(p.id)! } : p))

  const retracted = new Set(entries.map((e) => e.retract).filter(Boolean))
  if (retracted.size > 0) out.chat_messages = out.chat_messages.filter((m) => !retracted.has(m.id))
  return out
}

/** « 2 ventes et 1 message » */
export function describePending(entries: Entry[]): string {
  const count = (kinds: Entry['kind'][], one: string) => {
    const n = entries.filter((e) => kinds.includes(e.kind)).length
    return n === 0 ? null : `${n} ${one}${n > 1 ? 's' : ''}`
  }
  const parts = [count(['sale'], 'vente'), count(['return'], 'retour'), count(['message', 'retract'], 'message')].filter(Boolean)
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0] ?? ''
}
