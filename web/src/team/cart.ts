// Règles du panier : mêmes calculs que Cart.kt dans l'app Android.

/** Un article peut occuper deux lignes s'il est vendu à deux prix différents. */
export interface CartLine { productId: string; name: string; listPrice: number; unitPrice: number; quantity: number }

/** Remise au-delà de laquelle on demande une confirmation. */
const LARGE_DISCOUNT = 0.2

/** Deux décimales au plus, comme la base. */
export const money = (n: number) => Math.round(n * 100) / 100
export const lineTotal = (l: CartLine) => money(l.unitPrice * l.quantity)
export const cartTotal = (lines: CartLine[]) => money(lines.reduce((sum, l) => sum + lineTotal(l), 0))
export const itemCount = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.quantity, 0)
export const quantityOf = (lines: CartLine[], productId: string) => itemCount(lines.filter((l) => l.productId === productId))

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
  if (line.quantity > available) return { error: available === 0 ? 'Plus de stock disponible' : `Stock insuffisant : ${available} disponible${available > 1 ? 's' : ''}` }
  const at = lines.findIndex((l) => l.productId === line.productId && l.unitPrice === line.unitPrice)
  return { lines: at < 0 ? [...lines, line] : lines.map((l, i) => (i === at ? { ...l, quantity: l.quantity + line.quantity } : l)) }
}

/** Change la quantité d'une ligne, plafonnée au stock ; 0 la retire. */
export function setQuantity(lines: CartLine[], line: CartLine, quantity: number, stock: number): CartLine[] {
  const others = quantityOf(lines, line.productId) - line.quantity
  const capped = Math.min(quantity, Math.max(0, stock - others))
  return capped <= 0 ? lines.filter((l) => l !== line) : lines.map((l) => (l === line ? { ...l, quantity: capped } : l))
}

/** Négocie une ligne ; si l'article a déjà une ligne à ce prix, les deux se rejoignent. */
export function setPrice(lines: CartLine[], line: CartLine, unitPrice: number): CartLine[] {
  if (unitPrice === line.unitPrice) return lines
  const twin = lines.find((l) => l !== line && l.productId === line.productId && l.unitPrice === unitPrice)
  if (!twin) return lines.map((l) => (l === line ? { ...l, unitPrice } : l))
  return lines.filter((l) => l !== line).map((l) => (l === twin ? { ...l, quantity: l.quantity + line.quantity } : l))
}
