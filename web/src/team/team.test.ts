import { describe, expect, it } from 'vitest'
import { cashShare, changeVsYesterday, computeHome, formatCompact, localDay, shortRef } from './figures'
import type { Product, Quote, Sale, SaleReturn, Tables } from './model'
import { after, columnsOf, pullTable, startFrom } from './sync'
import { firstName, fullName, userInitials } from './user'

const now = new Date(2026, 11, 31, 10, 0)
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
const sale = (id: string, date: string, total: number, method = 'espece', seller = 'moi') =>
  ({ id, sale_date: date, total_price: total, payment_method: method, seller_id: seller }) as Sale
const product = (price: number, quantity: number, low = 5) => ({ price, quantity, low_stock_threshold: low }) as Product
const quote = (status: string, valid: string | null, seller = 'moi') => ({ status, valid_until: valid, seller_id: seller }) as Quote

const tables = {
  products: [product(100, 10), product(50, 5), product(20, 0)],
  sales: [
    sale('a', at(31, 8), 1000), sale('b', at(31, 9), 500, 'virement'), sale('c', at(30, 23), 600),
    sale('d', at(31, 0), 200, 'carte', 'autre'), sale('e', at(29, 9), 9000),
  ],
  returns: [{ sale_id: 'a', refund_amount: 300 }, { sale_id: 'a', refund_amount: 100 }] as SaleReturn[],
  quotes: [quote('draft', '2026-12-31'), quote('accepted', null, 'autre'), quote('draft', '2026-12-30'), quote('converted', null)],
}

describe('accueil', () => {
  it('compte toute la boutique pour un admin, retours déduits', () => {
    const d = computeHome(tables, null, now)
    expect(d).toMatchObject({ net: 1300, cash: 600, transfer: 500, yesterday: 600, salesCount: 3, lowStock: 2, openQuotes: 2, stockValue: 1250, products: 3 })
    expect(d.recent.map((s) => s.id)).toEqual(['b', 'a', 'd', 'c', 'e'])
    expect(d.recent[1]!.refunded).toBe(400)
    expect(changeVsYesterday(d)).toBe(117)
    expect(cashShare(d)).toBeCloseTo(0.4615, 3)
  })
  it('ne montre à un vendeur que ses ventes et ses devis', () => {
    expect(computeHome(tables, 'autre', now)).toMatchObject({ net: 200, cash: 0, salesCount: 1, yesterday: 0, openQuotes: 1 })
  })
  it('ne compare pas à une veille sans vente', () => {
    const d = computeHome({ ...tables, sales: [] }, null, now)
    expect(changeVsYesterday(d)).toBeNull()
    expect(cashShare(d)).toBe(0)
  })
  it('formate les montants, les jours et les références', () => {
    expect(formatCompact(1_240_000, String)).toBe('1,24\u00a0M')
    expect(formatCompact(84_500, String)).toBe('84,5\u00a0k')
    expect(formatCompact(9999, String)).toBe('9999')
    expect(localDay(now)).toBe('2026-12-31')
    expect(shortRef('a84434d3-1111')).toBe('A84434D3')
  })
})

describe('synchronisation', () => {
  // Faux serveur : applique le même filtre et le même ordre que la base
  const server = (rows: Product[]) => async <T extends keyof Tables>(_: T, p: Record<string, string>) => {
    const [, ts, id] = /updated_at\.gt\."(.+?)",and\(.*id\.gt\."(.+?)"/.exec(p.or!)!
    return rows
      .filter((r) => Date.parse(r.updated_at) > Date.parse(ts!) || (r.updated_at === ts && r.id > id!))
      .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
      .slice(0, Number(p.limit)) as Tables[T][]
  }
  const memory = (cursor?: string) => {
    const seen = new Set<string>()
    const db = {
      cursor,
      getMeta: async <T>() => db.cursor as T | undefined,
      applyPage: async (_: string, rows: { id: string }[], c: string) => { rows.forEach((r) => seen.add(r.id)); db.cursor = c },
    }
    return { db, seen }
  }
  const rows = (n: number, ts: string) => Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(6, '0'), updated_at: ts }) as Product)

  it('reçoit plus d\'une page de lignes écrites au même instant (clôture)', async () => {
    const { db, seen } = memory()
    await pullTable(db, 's', 'products', server(rows(1203, '2026-12-01T10:00:00.123456+00:00')))
    expect(seen.size).toBe(1203)
    expect(db.cursor).toBe('2026-12-01T10:00:00.123456+00:00')
  })
  it('relit un peu avant le curseur pour ne perdre aucune écriture lente', async () => {
    const { db, seen } = memory('2026-12-01T10:05:00+00:00')
    await pullTable(db, 's', 'products', server([
      ...rows(1, '2026-12-01T10:04:00+00:00'), { id: 'vieux', updated_at: '2026-12-01T09:00:00+00:00' } as Product]))
    expect([...seen]).toEqual(['000000'])
  })
  it('garde le curseur si la connexion coupe entre deux pages', async () => {
    const { db, seen } = memory()
    let calls = 0
    const cut: ReturnType<typeof server> = (t, p) => { if (++calls === 2) throw new Error('coupure'); return server(rows(800, '2026-12-01T10:00:00+00:00'))(t, p) }
    await expect(pullTable(db, 's', 'products', cut)).rejects.toThrow('coupure')
    expect(seen.size).toBe(500)
    expect(db.cursor).toBe('2026-12-01T10:00:00+00:00')
    await pullTable(db, 's', 'products', server(rows(800, '2026-12-01T10:00:00+00:00')))
    expect(seen.size).toBe(800)
  })
  it('construit les filtres attendus par la base', () => {
    expect(startFrom(undefined)).toBe('1970-01-01T00:00:00+00:00')
    expect(after('T', 'I')).toBe('(updated_at.gt."T",and(updated_at.eq."T",id.gt."I"))')
    expect(columnsOf('sale_items')).not.toContain('deleted_at')
    expect(columnsOf('sales')).toContain('deleted_at')
  })
})

describe('utilisateur', () => {
  it('affiche le nom du profil, sinon celui de l\'e-mail', () => {
    const p = { firstName: '', lastName: '', email: 'mze.ben.km@exemple.km' }
    expect([firstName(p), fullName(p), userInitials(p)]).toEqual(['Mze', 'Mze', 'MB'])
    const q = { firstName: 'Awa', lastName: 'Said', email: 'x@y.km' }
    expect([firstName(q), fullName(q), userInitials(q)]).toEqual(['Awa', 'Awa Said', 'AS'])
  })
})
