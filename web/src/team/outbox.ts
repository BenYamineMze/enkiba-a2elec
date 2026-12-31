import { cartTotal, lineTotal, money, type CartLine } from './cart'
import type { ChatMessage, Client, InventoryCount, InventorySession, Product, ProductCost, Quote, QuoteItem, Sale, SaleItem, SaleItemCost, SaleReturn, TableName, Tables } from './model'
import { defaultValidity, quoteRef } from './quotes'

// File d'envoi : tout ce qui est écrit sur l'appareil y entre d'abord, avec ou sans réseau.

/** Une requête à envoyer telle quelle au serveur. */
export interface Send {
  path: string
  method: 'POST' | 'PATCH'
  body: unknown
  /** Journal : son refus ne doit pas faire croire que la vente est refusée. */
  optional?: true
  /** PATCH qui doit toucher une ligne : aucune ligne veut dire que le serveur a refusé. */
  must?: true
}

export type Rows = { [T in TableName]?: Tables[T][] }

export interface Entry {
  /** Donné par la base locale : l'ordre d'envoi. */
  seq?: number
  kind: 'sale' | 'return' | 'message' | 'retract' | 'quote' | 'quote-edit' | 'product' | 'count'
  /** Lignes affichées tout de suite, comme si le serveur les avait déjà. */
  rows: Rows
  /** Effet sur le stock affiché. `ref` : la ligne qui le cause ; une fois reçue du serveur, l'effet y est déjà compté. */
  stock: { product_id: string; delta: number; table?: 'sale_items' | 'sale_returns'; ref?: string }[]
  /** Changement d'un article existant (jamais son stock). */
  fix?: ProductFix
  /** Message retiré. */
  retract?: string
  /** Changement d'un devis existant ; sans effet sur un devis déjà converti. */
  edit?: QuoteEdit
  send: Send[]
  /** Refus du serveur, s'il y en a eu un. */
  error?: string
}

export interface ProductFix { id: string; change: Partial<Omit<Product, 'id' | 'updated_at' | 'quantity'>> }
export interface QuoteEdit { id: string; change: Partial<Pick<Quote, 'status' | 'converted_sale_id' | 'deleted_at'>> }

export interface Author { userId: string; shopId: string }
export interface ClientInput { lastname: string; firstname: string; phone: string; address: string; email: string }

export const newId = () => crypto.randomUUID()

/** Journal des opérations, lu par l'onglet « Opérations » de l'app Android. */
export const audit = (who: Author, now: string, productId: string, operation: string, before: string, after: string) => ({
  id: newId(), shop_id: who.shopId, user_id: who.userId, entity: 'product', entity_id: productId,
  operation, old_value: before, new_value: after, created_at: now,
})

const newClient = (buyer: ClientInput, now: string): Client => ({
  id: newId(), updated_at: now, lastname: buyer.lastname.trim(), firstname: buyer.firstname.trim(),
  address: buyer.address.trim(), phone: buyer.phone.trim(), email: buyer.email.trim(),
})
/** Ligne telle qu'elle part au serveur, qui pose lui-même l'heure de modification. */
export const rowFor = (who: Author) => <T extends object>(r: T) => ({ ...r, shop_id: who.shopId, updated_at: undefined })

/**
 * Vente à enregistrer. Le stock n'est jamais envoyé : le serveur le calcule à l'arrivée des lignes.
 * `quote` : devis converti par cette vente ; son client est repris.
 */
export function saleEntry(who: Author, cart: CartLine[], products: Product[], payment: 'espece' | 'virement', buyer: ClientInput | null, date = new Date(), quote?: Quote): { id: string; entry: Entry } {
  const now = date.toISOString()
  const client = buyer && newClient(buyer, now)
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
    id, updated_at: now, seller_id: who.userId, client_id: client?.id ?? quote?.client_id ?? null, total_price: cartTotal(cart),
    payment_method: payment, has_negotiation: items.some((i) => i.list_price !== i.unit_price), sale_date: now, source_quote_id: quote?.id ?? null,
  }
  const send: Send[] = []
  const row = rowFor(who)
  if (client) send.push({ path: 'clients', method: 'POST', body: row(client) })
  send.push({ path: 'sales', method: 'POST', body: row(sale) }, { path: 'sale_items', method: 'POST', body: items.map(row) })
  if (log.length > 0) send.push({ path: 'audit_log', method: 'POST', body: log, optional: true })
  // Le serveur n'accepte la conversion qu'une fois la vente reçue
  const edit = quote && { id: quote.id, change: { status: 'converted', converted_sale_id: id } }
  if (edit) send.push(sendEdit(edit))
  return {
    id,
    entry: {
      kind: 'sale', send, ...(edit && { edit }),
      rows: { sales: [sale], sale_items: items, ...(client && { clients: [client] }) },
      stock: items.map((i) => ({ product_id: i.product_id, delta: -i.quantity, table: 'sale_items', ref: i.id })),
    },
  }
}

/** Un devis converti entre-temps sur un autre appareil n'est pas touché. */
const sendEdit = ({ id, change }: QuoteEdit): Send => ({ path: `quotes?id=eq.${id}&status=neq.converted`, method: 'PATCH', body: change })
export const quoteEditEntry = (id: string, change: QuoteEdit['change']): Entry => ({
  kind: 'quote-edit', rows: {}, stock: [], edit: { id, change }, send: [sendEdit({ id, change })],
})
/** Applique un changement à la copie locale d'un devis, avec la même règle que le serveur. */
export const editQuote = (q: Quote, { change }: QuoteEdit): Quote => (q.status === 'converted' ? q : { ...q, ...change })

/** Devis à enregistrer : brouillon, valable 30 jours, client obligatoire. Le stock ne bouge pas. */
export function quoteEntry(who: Author, cart: CartLine[], products: Product[], buyer: ClientInput, date = new Date()): { quote: Quote; entry: Entry } {
  const now = date.toISOString()
  const client = newClient(buyer, now)
  const quote: Quote = {
    id: newId(), updated_at: now, seller_id: who.userId, client_id: client.id, status: 'draft', total_price: cartTotal(cart),
    valid_until: defaultValidity(date), notes: null, converted_sale_id: null, created_at: now,
  }
  const items: QuoteItem[] = cart.map((l) => ({
    id: newId(), updated_at: now, quote_id: quote.id, product_id: l.productId, product_name: l.name, quantity: l.quantity,
    list_price: products.find((p) => p.id === l.productId)?.price ?? l.listPrice, unit_price: l.unitPrice, total_price: lineTotal(l),
  }))
  const row = rowFor(who)
  return {
    quote,
    entry: {
      kind: 'quote', stock: [], rows: { clients: [client], quotes: [quote], quote_items: items },
      send: [
        { path: 'clients', method: 'POST', body: row(client) },
        { path: 'quotes', method: 'POST', body: row(quote) },
        { path: 'quote_items', method: 'POST', body: items.map(row) },
      ],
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
  quotes: Quote[]; quote_items: QuoteItem[]
  product_costs: ProductCost[]; sale_item_costs: SaleItemCost[]; inventory_sessions: InventorySession[]; inventory_counts: InventoryCount[]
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
  for (const t of ['products', 'clients', 'sales', 'sale_items', 'sale_returns', 'chat_messages', 'quotes', 'quote_items', 'inventory_sessions'] as const) merge(t)
  for (const { edit } of entries) if (edit) out.quotes = out.quotes.map((q) => (q.id === edit.id ? editQuote(q, edit) : q)).filter((q) => !q.deleted_at)

  // La dernière saisie remplace la précédente
  const replace = <R>(rows: R[], added: R[], key: (r: R) => string) => (added.length === 0 ? rows : [...new Map([...rows, ...added].map((r) => [key(r), r])).values()])
  out.product_costs = replace(tables.product_costs, entries.flatMap((e) => e.rows.product_costs ?? []), (c) => c.id)
  out.inventory_counts = replace(tables.inventory_counts, entries.flatMap((e) => e.rows.inventory_counts ?? []), (c) => `${c.session_id} ${c.product_id}`)
  for (const { fix } of entries) if (fix) out.products = out.products.map((p) => (p.id === fix.id ? { ...p, ...fix.change } : p)).filter((p) => !p.deleted_at)

  const received = { sale_items: new Set(tables.sale_items.map((r) => r.id)), sale_returns: new Set(tables.sale_returns.map((r) => r.id)) }
  const moved = new Map<string, number>()
  for (const m of entries.flatMap((e) => e.stock)) {
    if (!m.table || !received[m.table].has(m.ref!)) moved.set(m.product_id, (moved.get(m.product_id) ?? 0) + m.delta)
  }
  if (moved.size > 0) out.products = out.products.map((p) => (moved.has(p.id) ? { ...p, quantity: p.quantity + moved.get(p.id)! } : p))

  const retracted = new Set(entries.map((e) => e.retract).filter(Boolean))
  if (retracted.size > 0) out.chat_messages = out.chat_messages.filter((m) => !retracted.has(m.id))
  return out
}

/** Écriture devenue sans objet pendant qu'elle attendait : le message à montrer, sinon null (refus ordinaire). */
export function obsolete(entry: Entry, status: number, message: string): string | null {
  // Un devis ne donne qu'une vente : la première arrivée au serveur (même règle que l'app Android)
  if (status === 409 && entry.kind === 'sale' && entry.edit && message.includes('sales_source_quote_uniq')) {
    return `${quoteRef(entry.edit.id)} : déjà converti en vente sur un autre appareil. La vente en double faite ici a été annulée.`
  }
  if (entry.kind === 'count' && message.includes('inventory_sessions_one_open')) return 'Un autre admin avait déjà ouvert un inventaire : celui ouvert ici a été abandonné. Comptez dans le sien.'
  if (entry.kind === 'count' && message.includes('Inventaire clos')) return "L'inventaire a été clos avant l'arrivée de certains comptages faits ici : ils n'ont pas été retenus."
  return null
}

/** « 2 ventes et 1 message » */
export function describePending(entries: Entry[]): string {
  const count = (kinds: Entry['kind'][], one: string) => {
    const n = entries.filter((e) => kinds.includes(e.kind)).length
    return n === 0 ? null : `${n} ${one}${n > 1 && !one.endsWith('s') ? 's' : ''}`
  }
  const parts = [count(['sale'], 'vente'), count(['return'], 'retour'), count(['quote', 'quote-edit'], 'devis'), count(['product'], 'article'), count(['count'], 'comptage'), count(['message', 'retract'], 'message')].filter(Boolean)
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0] ?? ''
}
