import { money, parsePrice } from './cart'
import type { InventoryCount, Product, SaleItem, SaleReturn } from './model'
import { audit, newId, rowFor, type Author, type Entry, type ProductFix, type Send } from './outbox'
import { UserError } from './rules'

// Création et modification d'un article (admin) : mêmes règles que ProductForm.kt dans l'app Android.

const DEFAULT_THRESHOLD = 5
const PACK_MAX = 10000
export const DEFAULT_CATEGORIES = [
  'Appareillage', 'Câbles & Fils Électriques', 'Éclairage', 'Tableaux & Protections', 'Domotique & Smart Home', 'Outils', 'Sécurité', 'Boîtiers', 'Autre',
]

export interface ArticleForm { name: string; category: string; price: string; cost: string; quantity: string; threshold: string; description: string; /** Vendu aussi au carton. */ packed: boolean; packSize: string; packPrice: string; /** Pièces pour 100 invités. */ feast: string }
export const emptyForm = (category = ''): ArticleForm => ({ name: '', category, price: '', cost: '', quantity: '', threshold: String(DEFAULT_THRESHOLD), description: '', packed: false, packSize: '', packPrice: '', feast: '' })
export const numberText = (n: number) => String(n).replace('.', ',')
export const formOf = (p: Product, cost: number | null): ArticleForm => ({
  name: p.name, category: p.category, price: numberText(p.price), cost: cost === null ? '' : numberText(cost),
  quantity: String(p.quantity), threshold: String(p.low_stock_threshold), description: p.description ?? '',
  packed: !!p.pack_size, packSize: p.pack_size ? String(p.pack_size) : '', packPrice: p.pack_size ? numberText(p.pack_price ?? 0) : '', feast: p.feast_per_100 ? numberText(p.feast_per_100) : '',
})

/** Entier positif ou nul de 6 chiffres au plus ; null sinon. */
export const parseCount = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : null)

interface Valid { name: string; category: string; price: number; cost: number | null; threshold: number; description: string; pack_size: number | null; pack_price: number | null; feast: number | null }
/** `hadCost` : un prix d'achat déjà saisi se corrige, mais ne s'efface plus. */
function validate(f: ArticleForm, hadCost: boolean): Valid {
  const must = <T>(value: T | null, message: string): T => { if (value === null) throw new UserError(message); return value }
  if (!f.name.trim()) throw new UserError('Le nom est obligatoire')
  if (!f.category.trim()) throw new UserError('Choisissez une catégorie')
  const size = f.packed ? must(parseCount(f.packSize), 'Indiquez le nombre de pièces par carton') : null
  if (size !== null && (size < 2 || size > PACK_MAX)) throw new UserError(`Un carton contient de 2 à ${PACK_MAX} pièces`)
  const feast = f.feast.trim() ? must(parsePrice(f.feast), 'Quantité pour une fête invalide') : null
  if (hadCost && !f.cost.trim()) throw new UserError("Le prix d'achat ne peut pas être effacé : corrigez-le")
  return {
    name: f.name.trim(), category: f.category.trim(), description: f.description.trim(),
    price: must(parsePrice(f.price), 'Prix de vente invalide'),
    cost: f.cost.trim() ? must(parsePrice(f.cost), "Prix d'achat invalide") : null,
    threshold: must(f.threshold.trim() ? parseCount(f.threshold) : DEFAULT_THRESHOLD, "Seuil d'alerte invalide"),
    pack_size: size, pack_price: size === null ? null : must(parsePrice(f.packPrice), 'Prix du carton invalide'),
    feast: feast || null,
  }
}

export const newQrCode = () => `PROD-${newId().slice(0, 8).toUpperCase()}`
const describe = (name: string, stock: number, price: number, size?: number | null, packPrice?: number | null) =>
  `${name} (stock : ${stock}, prix : ${price}${size ? `, carton de ${size} : ${packPrice}` : ''})`

const costRow = (id: string, cost: number, now: string) => ({ id, updated_at: now, cost_price: cost })
/** Un autre appareil a pu saisir le premier prix d'achat : création ignorée si la ligne existe, puis mise à jour. */
const sendCost = (who: Author, id: string, cost: number): Send[] => [
  { path: 'product_costs', method: 'POST', body: { product_id: id, shop_id: who.shopId, cost_price: cost } },
  { path: `product_costs?product_id=eq.${id}`, method: 'PATCH', body: { cost_price: cost }, must: true },
]
/** L'heure est posée par le serveur. */
const sendMove = (who: Author, id: string, delta: number, reason: 'initial' | 'restock' | 'adjustment'): Send =>
  ({ path: 'stock_movements', method: 'POST', body: { id: newId(), shop_id: who.shopId, product_id: id, delta, reason, created_by: who.userId } })
const sendLog = (...args: Parameters<typeof audit>): Send => ({ path: 'audit_log', method: 'POST', body: audit(...args), optional: true })
const sendFix = ({ id, change }: ProductFix): Send => ({ path: `products?id=eq.${id}`, method: 'PATCH', body: change, must: true })

/** Nouvel article : son stock de départ est un mouvement, jamais une quantité envoyée. */
export function createEntry(who: Author, form: ArticleForm, date = new Date()): { product: Product; entry: Entry } {
  const v = validate(form, false)
  const stock = parseCount(form.quantity)
  if (stock === null) throw new UserError('Quantité en stock invalide')
  const now = date.toISOString()
  const product: Product = {
    id: newId(), updated_at: now, name: v.name, category: v.category, description: v.description, qr_code: newQrCode(),
    price: v.price, quantity: 0, initial_stock: stock, low_stock_threshold: v.threshold,
    ...(v.pack_size !== null && { pack_size: v.pack_size, pack_price: v.pack_price }), ...(v.feast !== null && { feast_per_100: v.feast }),
  }
  return {
    product,
    entry: {
      kind: 'product', rows: { products: [product], ...(v.cost !== null && { product_costs: [costRow(product.id, v.cost, now)] }) },
      stock: stock > 0 ? [{ product_id: product.id, delta: stock }] : [],
      send: [
        { path: 'products', method: 'POST', body: { ...(rowFor(who)(product) as object), quantity: undefined } },
        ...(v.cost !== null ? sendCost(who, product.id, v.cost) : []),
        ...(stock > 0 ? [sendMove(who, product.id, stock, 'initial')] : []),
        sendLog(who, now, product.id, 'Ajout', '-', `Stock initial : ${stock}`),
      ],
    },
  }
}

/** Seuls les champs changés partent : un autre admin a pu modifier le reste. null : rien n'a changé. */
export function editEntry(who: Author, p: Product, cost: number | null, form: ArticleForm, date = new Date()): Entry | null {
  const v = validate(form, cost !== null)
  const now = date.toISOString()
  const next = { name: v.name, category: v.category, description: v.description, price: v.price, low_stock_threshold: v.threshold, pack_size: v.pack_size, pack_price: v.pack_price, feast_per_100: v.feast }
  const change = Object.fromEntries(Object.entries(next).filter(([k, value]) => value !== (p[k as keyof typeof next] ?? (typeof value === 'string' ? '' : null)))) as ProductFix['change']
  const changed = Object.keys(change).length > 0
  const newCost = v.cost !== null && v.cost !== cost ? v.cost : null
  if (!changed && newCost === null) return null
  const fix = { id: p.id, change }
  return {
    kind: 'product', stock: [], ...(changed && { fix }),
    rows: newCost !== null ? { product_costs: [costRow(p.id, newCost, now)] } : {},
    send: [
      ...(changed ? [sendFix(fix)] : []),
      ...(newCost !== null ? sendCost(who, p.id, newCost) : []),
      // Le journal est lu par les vendeurs : le prix d'achat n'y figure jamais
      ...(changed ? [sendLog(who, now, p.id, 'Modification', describe(p.name, p.quantity, p.price, p.pack_size, p.pack_price), describe(v.name, p.quantity, v.price, v.pack_size, v.pack_price))] : []),
    ],
  }
}

/** Réception ou correction du stock. La jauge repart du nouveau stock, comme dans l'app Android. */
export function stockEntry(who: Author, p: Product, delta: number, reason: 'restock' | 'adjustment', date = new Date()): Entry {
  const stock = p.quantity + delta
  const fix = { id: p.id, change: { initial_stock: Math.max(0, stock) } }
  return {
    kind: 'product', rows: {}, stock: [{ product_id: p.id, delta }], fix,
    send: [
      sendMove(who, p.id, delta, reason), sendFix(fix),
      sendLog(who, date.toISOString(), p.id, 'Modification', describe(p.name, p.quantity, p.price), describe(p.name, stock, p.price)),
    ],
  }
}

export function removeEntry(who: Author, p: Product, date = new Date()): Entry {
  const now = date.toISOString()
  const fix = { id: p.id, change: { deleted_at: now } }
  return { kind: 'product', rows: {}, stock: [], fix, send: [sendFix(fix), sendLog(who, now, p.id, 'Suppression', p.name, 'Article supprimé')] }
}

/** Marge par unité ; `rate` : part du prix de vente, null si l'article est gratuit. */
export const marginOf = (price: number, cost: number) => ({ amount: money(price - cost), rate: price > 0 ? (price - cost) / price : null })

/** Quantité vendue, moins les retours, sur les ventes gardées par l'appareil. */
export function soldOf(id: string, items: SaleItem[], returns: SaleReturn[], sales: { id: string }[]): number {
  const kept = new Set(sales.map((s) => s.id))
  const sum = (rows: { product_id: string; sale_id: string; quantity: number }[]) => rows.reduce((n, r) => (r.product_id === id && kept.has(r.sale_id) ? n + r.quantity : n), 0)
  return sum(items) - sum(returns)
}

/** Ouvre un inventaire (admin). Le serveur n'en accepte qu'un à la fois. */
export function openEntry(who: Author, date = new Date()): Entry {
  const now = date.toISOString()
  const id = newId()
  return {
    kind: 'count', stock: [], rows: { inventory_sessions: [{ id, updated_at: now, status: 'open', created_by: who.userId, created_at: now }] },
    send: [{ path: 'inventory_sessions', method: 'POST', body: { id, shop_id: who.shopId, created_by: who.userId } }],
  }
}

/** Comptage d'un article ; la dernière saisie compte, même si un autre appareil l'a déjà compté. */
export function countEntry(who: Author, sessionId: string, p: Product, counted: number, date = new Date()): Entry {
  const now = date.toISOString()
  const seen = { counted, expected: p.quantity, counted_by: who.userId }
  const row: InventoryCount = { id: newId(), updated_at: now, session_id: sessionId, product_id: p.id, ...seen, counted_at: now }
  return {
    kind: 'count', stock: [], rows: { inventory_counts: [row] },
    send: [
      // `counted_at` ne peut être écrit qu'en modification
      { path: 'inventory_counts?on_conflict=session_id,product_id', method: 'POST', body: { id: row.id, shop_id: who.shopId, session_id: sessionId, product_id: p.id, ...seen } },
      { path: `inventory_counts?session_id=eq.${sessionId}&product_id=eq.${p.id}`, method: 'PATCH', body: { ...seen, counted_at: now }, must: true },
    ],
  }
}
