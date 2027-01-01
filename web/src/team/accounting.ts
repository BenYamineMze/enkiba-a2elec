import { clientName, shortDate } from './quotes'
import { formatPrice } from '../format'
import { moment, type Report } from './documents'
import { localDay, paymentLabel, shortRef } from './figures'
import type { People, ShopInfo } from './model'
import type { ShopTables } from './outbox'
import { byMonth, lineMargin, linesIn, marginByProduct, marginStats, personName, salesIn, sumOf, type Range } from './stats'
import { workbook, type XCell, type XSheet } from './xlsx'

// Export comptable et clôture : mêmes feuilles et mêmes règles que AccountingExport.kt et ClosingRules.kt (Android).

const money = (n: number): XCell => ({ n, as: 'money' })
const int = (n: number): XCell => ({ n, as: 'int' })
const percent = (n: number | null): XCell => (n === null ? null : { n, as: 'percent' })

export function accountingSheets(data: ShopTables, people: People, shopName: string, period: string, range: Range, now = new Date()): XSheet[] {
  const sales = salesIn(data, range)
  const lines = linesIn(data, range)
  const margin = marginStats(lines)
  const clients = new Map(data.clients.map((c) => [c.id, clientName(c)]))
  const costs = new Map(data.product_costs.map((c) => [c.id, c.cost_price]))
  const names = new Map(data.sale_items.map((i) => [i.id, i.product_name]))
  const methods = [...new Set(sales.map((s) => s.payment_method))].sort()
  const gross = sumOf(sales, (s) => s.total_price), refunds = sumOf(sales, (s) => s.refunded)
  return [
    {
      name: 'Synthèse', columns: [['Indicateur', 44], ['Valeur', 22]],
      rows: [
        ['Boutique', shopName], ['Période', period], ['Exporté le', now], ['Ventes', int(sales.length)],
        ["Chiffre d'affaires brut (KMF)", money(gross)], ['Remboursements (KMF)', money(refunds)], ["Chiffre d'affaires net (KMF)", money(gross - refunds)],
        ...methods.map((m): XCell[] => [`  dont ${paymentLabel(m).toLowerCase()} (KMF)`, money(sumOf(sales.filter((s) => s.payment_method === m), (s) => s.net))]),
        ['Marge brute (KMF)', money(margin.margin)],
        ...(margin.rate !== null ? [['Taux de marge', percent(margin.rate)]] : []),
        ...(margin.missing > 0 ? [["Lignes sans prix d'achat (exclues de la marge)", int(margin.missing)]] : []),
      ],
    },
    {
      name: 'Ventes', columns: [['Date', 17], ['N°', 11], ['Vendeur', 20], ['Client', 20], ['Paiement', 14], ['Montant', 12], ['Remboursé', 12], ['Net', 12], ['Prix négocié', 12]],
      rows: sales.map((s) => [
        new Date(s.sale_date), shortRef(s.id), personName(people, s.seller_id), clients.get(s.client_id ?? '') ?? null, paymentLabel(s.payment_method),
        money(s.total_price), money(s.refunded), money(s.net), s.has_negotiation ? 'Oui' : 'Non',
      ]),
    },
    {
      name: 'Lignes',
      columns: [['Date', 17], ['Vente', 11], ['Produit', 30], ['Quantité', 10], ['Prix catalogue', 14], ['Prix appliqué', 14], ['Total', 12], ['Qté retournée', 13], ['Remboursé', 12], ['Net', 12], ["Prix d'achat", 12], ['Marge', 12]],
      rows: lines.map((l) => [
        new Date(l.sale_date), shortRef(l.sale_id), l.product_name, int(l.quantity), money(l.list_price), money(l.unit_price), money(l.total_price),
        int(l.returned), money(l.refunded), money(l.revenue), l.cost === null ? null : money(l.cost), l.cost === null ? null : money(lineMargin(l)),
      ]),
    },
    {
      // Retours faits pendant la période, quelle que soit la date de la vente
      name: 'Retours', columns: [['Date', 17], ['Vente', 11], ['Produit', 30], ['Quantité', 10], ['Remboursé', 12], ['Fait par', 20]],
      rows: data.sale_returns.filter((r) => Date.parse(r.created_at) >= range.start && Date.parse(r.created_at) < range.end)
        .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
        .map((r) => [new Date(r.created_at), shortRef(r.sale_id), names.get(r.sale_item_id) ?? null, int(r.quantity), money(r.refund_amount), personName(people, r.created_by)]),
    },
    {
      name: 'Stock', columns: [['Produit', 30], ['Catégorie', 20], ['Quantité', 10], ['Prix de vente', 13], ["Prix d'achat", 12], ['Valeur (vente)', 14], ['Valeur (achat)', 14]],
      rows: [...data.products].sort((a, b) => a.category.localeCompare(b.category, 'fr') || a.name.localeCompare(b.name, 'fr')).map((p) => {
        const cost = costs.get(p.id), left = Math.max(0, p.quantity)
        return [p.name, p.category, int(p.quantity), money(p.price), cost === undefined ? null : money(cost), money(p.price * left), cost === undefined ? null : money(cost * left)]
      }),
    },
    {
      name: 'Marge', columns: [['Produit', 30], ['Vendus', 10], ['CA net', 12], ['Marge', 12], ['Taux', 9], ['Remarque', 34]],
      rows: marginByProduct(lines).map((p) => [
        p.name, int(p.sold), money(p.revenue), p.known > 0 ? money(p.margin) : null, percent(p.covered > 0 ? p.margin / p.covered : null),
        p.unknown > 0 ? `Prix d'achat manquant sur ${p.unknown} ligne(s)` : null,
      ]),
    },
  ]
}
export const accountingFile = (...args: Parameters<typeof accountingSheets>) => workbook(accountingSheets(...args))

/** Nom de fichier sans accent ni espace. */
export const filePart = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'document'

/** « 2026-12-31 », jour inclus → le lendemain à 0 h, heure de l'appareil. */
export function endOf(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d! + 1)
}
/** Dernier jour inclus d'une clôture, dont la fin est exclue. */
export const lastDay = (closedUntil: string) => localDay(new Date(Date.parse(closedUntil) - 1))
/** Aujourd'hui n'est pas fini : le serveur refuse une clôture qui l'inclut. */
export const closingDays = (now = new Date()) => ({
  yesterday: localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)),
  month: localDay(new Date(now.getFullYear(), now.getMonth(), 0)),
  year: localDay(new Date(now.getFullYear(), 0, 0)),
})

export function closingReport(data: ShopTables, shop: ShopInfo, day: string, now = new Date()): Report {
  const range = { start: 0, end: endOf(day).getTime() }
  const sales = salesIn(data, range)
  const margin = marginStats(linesIn(data, range))
  const gross = sumOf(sales, (s) => s.total_price), refunds = sumOf(sales, (s) => s.refunded)
  const kmf = (n: number) => `${n < 0 ? '−\u00a0' : ''}${formatPrice(Math.abs(n))} KMF`
  return {
    kind: 'report', title: 'Clôture', file: 'Cloture', date: now.toISOString(), shop,
    info: [`Jusqu'au ${shortDate(day)} inclus`, `Édité le ${moment(now.toISOString())}`, `${sales.length} vente${sales.length > 1 ? 's' : ''}`],
    blocks: [
      {
        type: 'table', size: 9, columns: [{ title: 'Mois', share: 50 }, { title: 'Ventes', share: 20, align: 'right' }, { title: 'Encaissé net', share: 30, align: 'right' }],
        rows: byMonth(sales).map((m) => [{ text: m.label }, { text: String(m.count) }, { text: kmf(m.net) }]),
      },
      {
        type: 'totals', label: 'Encaissé net', amount: kmf(gross - refunds), euros: gross - refunds,
        lines: [["Chiffre d'affaires brut", kmf(gross)], ['Remboursements', `− ${kmf(refunds)}`], ...(margin.known ? [['Marge brute', kmf(margin.margin)] as [string, string]] : [])],
        notes: ["Ventes, retours et devis clos de la période sont archivés : retirés de l'application, conservés sur le serveur.", 'Le détail complet est dans le classeur Excel de la clôture.'],
      },
    ],
  }
}
