import type { Trade } from '../trades'
/** Lignes du serveur gardées sur le téléphone (colonnes utiles seulement). */
interface Row { id: string; updated_at: string; deleted_at?: string | null; archived_at?: string | null }

export interface Product extends Row {
  name: string
  category: string
  description: string | null
  qr_code: string | null
  price: number
  quantity: number
  initial_stock: number
  low_stock_threshold: number
  /** Nom du fichier de la photo ; absent des lignes reçues avant cette colonne. */
  image?: string | null
  /** Vente au carton : pièces par carton et prix du carton, toujours ensemble. */
  pack_size?: number | null
  pack_price?: number | null
  /** Pièces à prévoir pour 100 invités (« Préparer une fête »). */
  feast_per_100?: number | null
}

export interface Client extends Row {
  firstname: string | null
  lastname: string | null
  address: string | null
  phone: string | null
  email: string | null
}

export interface Sale extends Row {
  seller_id: string
  client_id: string | null
  total_price: number
  payment_method: string
  has_negotiation: boolean
  sale_date: string
  source_quote_id: string | null
}

interface Line extends Row {
  product_id: string
  product_name: string
  quantity: number
  list_price: number
  unit_price: number
  total_price: number
  /** Vendu au carton : copie de l'article ce jour-là. `quantity` et `unit_price` restent à la pièce. */
  pack_size?: number | null
  pack_price?: number | null
}
export interface SaleItem extends Line { sale_id: string }
export interface QuoteItem extends Line { quote_id: string }

export interface SaleReturn extends Row {
  sale_id: string
  sale_item_id: string
  product_id: string
  quantity: number
  refund_amount: number
  created_by: string
  created_at: string
}

export interface Quote extends Row {
  seller_id: string
  client_id: string | null
  status: string
  total_price: number
  valid_until: string | null
  notes: string | null
  converted_sale_id: string | null
  created_at: string
}

export interface ChatMessage extends Row { sender_id: string; body: string; created_at: string }

/** Prix d'achat ; `id` est celui de l'article. Réservé aux admins. */
export interface ProductCost extends Row { cost_price: number }

/** Prix d'achat figé à la vente ; `id` est celui de la ligne vendue. Réservé aux admins. */
export interface SaleItemCost extends Row { cost_price: number }

export interface InventorySession extends Row { status: 'open' | 'validated' | 'cancelled'; created_by: string; created_at: string }
export interface InventoryCount extends Row {
  session_id: string
  product_id: string
  counted: number
  /** Stock vu par l'appareil au moment du comptage. */
  expected: number
  counted_by: string
  counted_at: string
}

export interface Tables {
  products: Product
  clients: Client
  sales: Sale
  sale_items: SaleItem
  sale_returns: SaleReturn
  quotes: Quote
  quote_items: QuoteItem
  chat_messages: ChatMessage
  product_costs: ProductCost
  sale_item_costs: SaleItemCost
  inventory_sessions: InventorySession
  inventory_counts: InventoryCount
}
export type TableName = keyof Tables

export interface ShopInfo { id: string; name: string; address: string | null; phone: string | null; email: string | null; trade?: Trade }
/** Colonnes de ShopInfo. */
export const SHOP_INFO = 'id,name,address,phone,email,trade'
export interface Person { username: string; lastname: string }
export type People = Record<string, Person>
export type Role = 'admin' | 'seller'
export interface Membership { shop: ShopInfo; role: Role }
