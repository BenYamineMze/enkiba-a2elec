// Règles du panier : mêmes calculs que Cart.kt dans l'app Android.

import type { Product, QuoteItem, SaleItem, SaleReturn } from './model'

/**
 * Un article peut occuper plusieurs lignes : deux prix, ou à la pièce et au carton.
 * `pack` : pièces par carton ; quantité et prix sont alors ceux du carton.
 */
export interface CartLine { productId: string; name: string; listPrice: number; unitPrice: number; quantity: number; pack?: number }

/** Remise au-delà de laquelle on demande une confirmation. */
const LARGE_DISCOUNT = 0.2

/** Deux décimales au plus, comme la base. */
export const money = (n: number) => Math.round(n * 100) / 100
export const lineTotal = (l: CartLine) => money(l.unitPrice * l.quantity)
export const cartTotal = (lines: CartLine[]) => money(lines.reduce((sum, l) => sum + lineTotal(l), 0))
export const itemCount = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.quantity, 0)
export const piecesOf = (l: CartLine) => l.quantity * (l.pack ?? 1)
/** Pièces d'un article déjà au panier, cartons compris. */
export const quantityOf = (lines: CartLine[], productId: string) => lines.reduce((sum, l) => (l.productId === productId ? sum + piecesOf(l) : sum), 0)
const sameLine = (a: CartLine, b: CartLine, unitPrice = b.unitPrice) => a.productId === b.productId && a.pack === b.pack && a.unitPrice === unitPrice

/** Part de remise sur le prix catalogue, 0 sans remise. */
export const discountRate = (list: number, unit: number) => (list <= 0 || unit >= list ? 0 : (list - unit) / list)
export const needsConfirmation = (list: number, unit: number) => discountRate(list, unit) > LARGE_DISCOUNT

/** « 1 500,50 » → 1500.5 ; null si ce n'est pas un prix. */
export function parsePrice(text: string): number | null {
  const t = text.replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? money(Number(t)) : null
}

type Added = { lines: CartLine[] } | { error: string }

/** Ajoute au panier : même article au même prix → une seule ligne ; jamais plus que le stock. */
export function addLine(lines: CartLine[], line: CartLine, stock: number): Added {
  if (!Number.isInteger(line.quantity) || line.quantity <= 0) return { error: 'Quantité invalide' }
  const available = Math.max(0, stock - quantityOf(lines, line.productId))
  if (line.pack && piecesOf(line) > available) {
    const full = Math.floor(available / line.pack)
    return { error: full === 0 ? 'Pas assez de stock pour un carton' : `Stock insuffisant : ${full} carton${full > 1 ? 's' : ''} disponible${full > 1 ? 's' : ''}` }
  }
  if (line.quantity > available) return { error: available === 0 ? 'Plus de stock disponible' : `Stock insuffisant : ${available} disponible${available > 1 ? 's' : ''}` }
  const at = lines.findIndex((l) => sameLine(l, line))
  return { lines: at < 0 ? [...lines, line] : lines.map((l, i) => (i === at ? { ...l, quantity: l.quantity + line.quantity } : l)) }
}

/** Change la quantité d'une ligne, plafonnée au stock ; 0 la retire. */
export function setQuantity(lines: CartLine[], line: CartLine, quantity: number, stock: number): CartLine[] {
  const others = quantityOf(lines, line.productId) - piecesOf(line)
  const capped = Math.min(quantity, Math.floor(Math.max(0, stock - others) / (line.pack ?? 1)))
  return capped <= 0 ? lines.filter((l) => l !== line) : lines.map((l) => (l === line ? { ...l, quantity: capped } : l))
}

/** Négocie une ligne ; si l'article a déjà une ligne à ce prix, les deux se rejoignent. */
export function setPrice(lines: CartLine[], line: CartLine, unitPrice: number): CartLine[] {
  if (unitPrice === line.unitPrice) return lines
  const twin = lines.find((l) => l !== line && sameLine(l, line, unitPrice))
  if (!twin) return lines.map((l) => (l === line ? { ...l, unitPrice } : l))
  return lines.filter((l) => l !== line).map((l) => (l === twin ? { ...l, quantity: l.quantity + line.quantity } : l))
}

/** Prix catalogue du moment ; celui du panier si l'article, ou ce carton, n'existe plus. */
export function catalogPrice(products: Product[], l: CartLine): number {
  const p = products.find((x) => x.id === l.productId)
  if (!l.pack) return p?.price ?? l.listPrice
  return p?.pack_size === l.pack ? p.pack_price ?? l.listPrice : l.listPrice
}

/** Quantités et prix d'une ligne enregistrée, toujours à la pièce ; le total garde le montant exact. */
export function storedLine(l: CartLine, list: number) {
  const size = l.pack ?? 1
  return {
    product_id: l.productId, product_name: l.name, quantity: piecesOf(l),
    list_price: money(list / size), unit_price: money(l.unitPrice / size), total_price: lineTotal(l),
    // Toujours présents : le serveur refuse un envoi dont les lignes n'ont pas les mêmes champs
    pack_size: l.pack ?? null, pack_price: l.pack ? list : null,
  }
}

type Stored = Pick<SaleItem | QuoteItem, 'product_id' | 'product_name' | 'quantity' | 'list_price' | 'unit_price' | 'total_price' | 'pack_size' | 'pack_price'>
/** L'inverse : une ligne enregistrée telle qu'elle a été vendue, au carton ou à la pièce. */
export function cartLine(i: Stored): CartLine {
  const base = { productId: i.product_id, name: i.product_name }
  if (!i.pack_size) return { ...base, listPrice: i.list_price, unitPrice: i.unit_price, quantity: i.quantity }
  const count = i.quantity / i.pack_size
  return { ...base, listPrice: i.pack_price ?? i.list_price * i.pack_size, unitPrice: money(i.total_price / count), quantity: count, pack: i.pack_size }
}

/** À rendre pour `quantity` pièces. Le dernier retour solde la ligne : jamais plus que ce qui a été payé. */
export function refundOf(item: SaleItem, quantity: number, returns: SaleReturn[]): number {
  const before = returns.filter((r) => r.sale_item_id === item.id)
  const left = Math.max(0, money(item.total_price - before.reduce((sum, r) => sum + r.refund_amount, 0)))
  const back = before.reduce((sum, r) => sum + r.quantity, 0) + quantity
  return back >= item.quantity ? left : Math.min(left, money((item.total_price * quantity) / item.quantity))
}
