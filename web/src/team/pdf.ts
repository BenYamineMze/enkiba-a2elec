import { jsPDF } from 'jspdf'
import { formatPrice, initials } from '../format'
import { inCartons } from '../packs'
import { moment, wrap, type Cell, type Column, type Paper, type Report } from './documents'
// Plus Jakarta Sans de l'app Android, réduite aux caractères latins (pyftsubset), dans le code : le PDF se crée sans réseau
import bold from './fonts/bold.ttf?inline'
import medium from './fonts/medium.ttf?inline'
import regular from './fonts/regular.ttf?inline'
import type { ShopInfo } from './model'
import { qrBars } from './qr'
import { clientName, shortDate } from './quotes'

// Mise en page A4 des factures, devis et rapports : la même que pdf/EnkibaPdf.kt dans l'app Android.

const C = {
  green: '#34C98B', greenText: '#0E7A4F', onGreen: '#0B3B27', pastel: '#DDF5EA', card: '#F4F8F6', zebra: '#FAFCFB', rule: '#E3ECE8',
  text: '#17241F', muted: '#5E6E68', faint: '#8A9893', strike: '#9AA8A2', orange: '#B4561C', logo: '#F0904A', white: '#FFFFFF',
}
const FONT = 'Jakarta'
const FILES = { normal: regular, medium, bold }
type Weight = keyof typeof FILES
type Align = 'left' | 'center' | 'right'
interface Ink { size: number; color?: string; weight?: Weight; align?: Align }

const W = 595, H = 842, M = 36, INNER = W - 2 * M, BOTTOM = H - 58
const KMF_TO_EUR = 0.00203

const kmf = (n: number) => `${formatPrice(n)} KMF`
/** Conversion indicative, à taux fixe. */
const eur = (n: number) => `≈ ${(n * KMF_TO_EUR).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '\u00a0')} €`
const filled = (...parts: (string | null | undefined)[]) => parts.flatMap((p) => p?.trim() || [])

class Page {
  y = M
  private onBreak: (() => void) | null = null
  constructor(readonly doc: jsPDF) {
    for (const weight of Object.keys(FILES) as Weight[]) {
      doc.addFileToVFS(`${weight}.ttf`, FILES[weight].split(',')[1]!)
      doc.addFont(`${weight}.ttf`, FONT, weight)
    }
  }

  private pen({ size, color = C.text, weight = 'normal' }: Ink) {
    this.doc.setFont(FONT, weight).setFontSize(size).setTextColor(color)
  }
  measure(s: string, ink: Ink): number { this.pen(ink); return this.doc.getTextWidth(s) }
  /** `y` : la ligne de base du texte. */
  text(s: string, x: number, y: number, ink: Ink) {
    // Accents composés : la police n'a que les lettres accentuées d'un seul tenant
    const t = s.normalize('NFC')
    this.pen(ink)
    this.doc.text(t, x, y, { align: ink.align ?? 'left' })
  }
  wrap(s: string, width: number, ink: Ink, max?: number) { return wrap(s.normalize('NFC'), width, (t) => this.measure(t, ink), max) }
  rect(x: number, y: number, w: number, h: number, color: string, radius = 0) {
    this.doc.setFillColor(color).roundedRect(x, y, w, h, radius, radius, 'F')
  }
  line(x1: number, y: number, x2: number, color = C.rule) { this.doc.setDrawColor(color).setLineWidth(0.6).line(x1, y, x2, y) }

  /** Nouvelle page si `needed` points ne tiennent plus sur celle-ci. */
  ensure(needed: number) {
    if (this.y + needed <= BOTTOM) return
    this.doc.addPage()
    this.y = M
    this.onBreak?.()
  }

  /** Pastille aux initiales, nom et coordonnées à gauche ; titre et références à droite ; filet vert. */
  header(shop: ShopInfo, title: string, right: string[]) {
    const top = this.y
    const small: Ink = { size: 8.5, color: C.muted }
    this.rect(M, top, 44, 44, C.pastel, 11)
    this.text(initials(shop.name), M + 22, top + 28, { size: 15, color: C.greenText, weight: 'bold', align: 'center' })
    const name: Ink = { size: 15, weight: 'bold' }
    this.text(this.wrap(shop.name, 330, name, 1)[0]!, M + 56, top + 16, name)
    let left = top + 29
    for (const l of filled(shop.address, filled(shop.phone, shop.email).join(' · '))) { this.text(this.wrap(l, 250, small, 1)[0]!, M + 56, left, small); left += 11 }
    this.text(title, W - M, top + 20, { size: 21, color: C.greenText, weight: 'bold', align: 'right' })
    let y = top + 33
    for (const l of right) { this.text(l, W - M, y, { ...small, align: 'right' }); y += 11 }
    this.y = Math.max(top + 50, left, y) + 6
    this.rect(M, this.y, INNER, 2.5, C.green, 1.25)
    this.y += 18.5
  }

  /** À gauche le client, à droite les informations du document. */
  cards(title: string, lines: string[], pairs: [string, string][]) {
    const top = this.y, gap = 10, lw = INNER * 0.56, rw = INNER - lw - gap, rx = M + lw + gap
    const lh = 28 + lines.length * 12, rh = 16 + pairs.length * 13
    this.rect(M, top, lw, lh, C.card, 9)
    this.text(title, M + 11, top + 15, { size: 8.5, color: C.greenText, weight: 'medium' })
    lines.forEach((l, i) => {
      const ink: Ink = i === 0 ? { size: 10.5, weight: 'bold' } : { size: 8.5, color: C.muted }
      this.text(this.wrap(l, lw - 22, ink, 1)[0]!, M + 11, top + 29 + i * 12, ink)
    })
    this.rect(rx, top, rw, rh, C.card, 9)
    pairs.forEach(([k, v], i) => {
      const y = top + 20 + i * 13
      const ink: Ink = { size: 8.5, weight: 'medium', align: 'right' }
      this.text(k, rx + 11, y, { size: 8.5, color: C.muted })
      this.text(this.wrap(v, rw - 90, ink, 1)[0]!, rx + rw - 11, y, ink)
    })
    this.y = top + Math.max(lh, rh) + 16
  }

  /** Lignes alternées ; les titres reviennent en haut de chaque page. */
  table(columns: Column[], rows: Cell[][], size: number) {
    const pad = 8, step = size + 3, unit = INNER / columns.reduce((sum, c) => sum + c.share, 0)
    let edge = M
    const cols = columns.map((c) => {
      const left = edge, width = c.share * unit, align = c.align ?? 'left'
      edge += width
      return { ...c, align, width: width - 2 * pad, x: align === 'left' ? left + pad : align === 'right' ? left + width - pad : left + width / 2 }
    })
    const titles = () => {
      this.rect(M, this.y, INNER, 20, C.pastel, 7)
      for (const { title, x, align } of cols) this.text(title, x, this.y + 13.5, { size: 8.5, color: C.onGreen, weight: 'medium', align })
      this.y += 24
    }
    this.ensure(60)
    titles()
    this.onBreak = () => { this.y += 4; titles() }
    rows.forEach((row, i) => {
      const texts = row.map((cell, c) => this.wrap(cell.text, cols[c]!.width, { size }, 3))
      const h = 13 + Math.max(...row.map((cell, c) => texts[c]!.length + (cell.note || cell.strike ? 1 : 0))) * step
      this.ensure(h)
      if (i % 2 === 1) this.rect(M, this.y - 2, INNER, h, C.zebra)
      row.forEach((cell, c) => {
        const { x, align } = cols[c]!
        let y = this.y + step
        for (const t of texts[c]!) { this.text(t, x, y, { size, align }); y += step }
        if (cell.note) this.text(this.wrap(cell.note, cols[c]!.width, { size: 7.5 }, 1)[0]!, x, y, { size: 7.5, color: cell.noteColor ?? C.muted, align })
        if (cell.strike) {
          const ink: Ink = { size: 7.5, color: C.strike, align }
          this.text(cell.strike, x, y, ink)
          this.line(x - this.measure(cell.strike, ink), y - 2.6, x, C.strike)
        }
      })
      this.y += h
      this.line(M, this.y - 2, W - M)
    })
    this.onBreak = null
    this.y += 8
  }

  /** Étiquettes à découper : code QR, nom, prix et code en clair. */
  labels(labels: { name: string; price: string; code: string }[]) {
    const gap = 10, w = (INNER - 2 * gap) / 3, h = 178, qr = 104
    labels.forEach((l, i) => {
      if (i % 3 === 0) this.ensure(h + gap)
      const x = M + (i % 3) * (w + gap), top = this.y, middle = x + w / 2
      this.doc.setDrawColor(C.rule).setLineWidth(0.8).roundedRect(x, top, w, h, 9, 9, 'S')
      const { size, bars } = qrBars(l.code)
      // Marge blanche de deux cases en plus de celle de l'étiquette
      const k = qr / (size + 4), left = middle - (size * k) / 2, up = top + 8 + 2 * k
      this.doc.setFillColor('#000000')
      for (const b of bars) this.doc.rect(left + b.x * k, up + b.y * k, b.w * k, k + 0.05, 'F')
      const name: Ink = { size: 9, weight: 'medium', align: 'center' }
      this.wrap(l.name, w - 16, name, 2).forEach((t, n) => this.text(t, middle, top + qr + 24 + n * 11, name))
      this.text(l.price, middle, top + h - 22, { size: 10, color: C.greenText, weight: 'bold', align: 'center' })
      this.text(this.wrap(l.code, w - 16, { size: 7 }, 1)[0]!, middle, top + h - 9, { size: 7, color: C.faint, align: 'center' })
      if (i % 3 === 2 || i === labels.length - 1) this.y = top + h + gap
    })
  }

  /** Montants et encadré vert à droite, texte libre à gauche. */
  totals(lines: [string, string][], label: string, amount: string, euros: string | null, notes: string[]) {
    const left = W - M - 220
    const small: Ink = { size: 8.5, color: C.muted }
    const free = notes.flatMap((n) => this.wrap(n, left - M - 16, small))
    this.ensure(Math.max(lines.length * 14 + 54, 13 + free.length * 11))
    const top = this.y
    let y = top
    for (const [k, v] of lines) {
      y += 13
      this.text(k, left, y, { size: 9, color: C.muted })
      this.text(v, W - M, y, { size: 9, align: 'right' })
    }
    y += 7
    this.rect(left, y, 220, 28, C.green, 9)
    this.text(label, left + 11, y + 18, { size: 10, color: C.onGreen, weight: 'bold' })
    this.text(amount, W - M - 11, y + 19, { size: 13, color: C.onGreen, weight: 'bold', align: 'right' })
    y += 40
    if (euros) this.text(euros, W - M, y, { ...small, align: 'right' })
    free.forEach((n, i) => this.text(n, M, top + 13 + i * 11, small))
    this.y = Math.max(y, top + 13 + free.length * 11) + 14
  }

  /** Zone de date et de signature du client. */
  agreement() {
    this.ensure(78)
    const half = (INNER - 10) / 2
    ;['Date', 'Bon pour accord · signature du client'].forEach((t, i) => {
      const x = M + i * (half + 10)
      this.rect(x, this.y, half, 66, C.card, 9)
      this.text(t, x + 11, this.y + 15, { size: 8.5, color: C.greenText, weight: 'medium' })
    })
  }

  /** Coordonnées à gauche, « Page x / n · Édité avec Enkiba » à droite, sur chaque page. */
  footers(shop: ShopInfo) {
    const ink: Ink = { size: 8, color: C.faint }
    const signature = 'Édité avec Enkiba'
    const contact = this.wrap(filled(shop.name, shop.address, shop.phone, shop.email).join(' • '), INNER - 200, ink, 1)[0]!
    const pages = this.doc.getNumberOfPages()
    const y = H - 30
    for (let n = 1; n <= pages; n++) {
      this.doc.setPage(n)
      this.line(M, y - 14, W - M)
      this.text(contact, M, y, ink)
      const x = W - M - this.measure(signature, ink)
      this.text(signature, x, y, ink)
      this.logo(x - 15, y - 8.5, 11)
      this.text(`Page ${n} / ${pages}  ·`, x - 20, y, { ...ink, align: 'right' })
    }
  }

  /** Le logo de l'app, en formes pour rester net à l'impression (repère 96 × 96 de enkiba_logo.xml). */
  private logo(x: number, y: number, size: number) {
    const k = size / 96
    const box = (l: number, t: number, w: number, h: number, r: number, color: string) => this.rect(x + l * k, y + t * k, w * k, h * k, color, r * k)
    box(0, 0, 96, 96, 21, C.card)
    box(18, 18, 22.5, 22.5, 3.75, C.greenText); box(23.25, 23.25, 12, 12, 1.88, C.card); box(26.25, 26.25, 6, 6, 1.12, C.logo)
    for (const [l, t, w, h] of [[45.75, 18, 11.25, 11.25], [62.25, 18, 15.75, 11.25], [45.75, 34.5, 32.25, 11.25], [18, 51, 11.25, 27], [34.5, 51, 43.5, 11.25], [34.5, 66.75, 22.5, 11.25]] as const) box(l, t, w, h, 2.25, C.green)
    box(62.25, 66.75, 15.75, 11.25, 2.25, C.logo)
  }
}

function start(title: string, author: string): Page {
  const doc = new jsPDF({ unit: 'pt', format: [W, H], compress: true, putOnlyUsedFonts: true })
  doc.setProperties({ title, author, creator: 'Enkiba' })
  doc.setLanguage('fr')
  return new Page(doc)
}

function renderReport(r: Report): ArrayBuffer {
  const page = start(r.title, r.shop.name)
  page.header(r.shop, r.title, r.info)
  for (const b of r.blocks) {
    if (b.type === 'table') page.table(b.columns, b.rows, b.size)
    else if (b.type === 'totals') page.totals(b.lines, b.label, b.amount, b.euros === undefined ? null : eur(b.euros), b.notes)
    else page.labels(b.labels)
  }
  page.footers(r.shop)
  return page.doc.output('arraybuffer')
}

const LINES: Column[] = [{ title: 'Article', share: 52 }, { title: 'Qté', share: 10, align: 'center' }, { title: 'Prix unitaire', share: 19, align: 'right' }, { title: 'Total', share: 19, align: 'right' }]
const cellsOf = (l: Paper['lines'][number]): Cell[] => [
  { text: l.name, ...(l.returned > 0 && { note: l.pack ? `Retour : ${inCartons(l.returned, l.pack)}` : `${l.returned} retourné${l.returned > 1 ? 's' : ''}`, noteColor: C.orange }) },
  { text: String(l.quantity) }, { text: formatPrice(l.unit), ...(l.unit !== l.list && { strike: formatPrice(l.list) }) }, { text: formatPrice(l.total) },
]

export function renderPaper(p: Paper | Report): ArrayBuffer {
  if (p.kind === 'report') return renderReport(p)
  const invoice = p.kind === 'invoice'
  const title = invoice ? 'Facture' : 'Devis'
  const page = start(`${title} ${p.ref}`, p.shop.name)
  page.header(p.shop, title, [`N° ${p.ref}`, moment(p.date), ...(p.validUntil ? [`Valable jusqu'au ${shortDate(p.validUntil)}`] : [])])
  const { client } = p
  page.cards(
    invoice ? 'Facturé à' : 'Devis pour',
    client ? [clientName(client) || 'Client', ...filled(client.address, filled(client.phone, client.email).join(' · '))] : ['Client de passage'],
    [
      ...(invoice ? [['Paiement', p.payment ?? '—'], ['Vendeur', p.seller]] : [['Établi par', p.seller], ...(p.validUntil ? [['Validité', shortDate(p.validUntil)]] : [])]) as [string, string][],
      ['Boutique', p.shop.name],
    ],
  )
  page.table(LINES, p.lines.map(cellsOf), 9)
  const struck = p.lines.some((l) => l.unit !== l.list) ? ['Prix barré : prix catalogue avant remise.'] : []
  if (invoice) {
    page.totals([['Sous-total', kmf(p.total)], ...(p.refunded > 0 ? [['Remboursé (retours)', `− ${kmf(p.refunded)}`] as [string, string]] : [])],
      'Net à payer', kmf(p.total - p.refunded), eur(p.total - p.refunded), [...struck, 'Merci pour votre achat.'])
  } else {
    const limit = p.validUntil ? [`Ce devis est valable jusqu'au ${shortDate(p.validUntil)}. Au-delà, les prix et la disponibilité peuvent changer.`] : []
    page.totals([], 'Total du devis', kmf(p.total), eur(p.total), [...filled(p.notes), ...struck, ...limit])
    page.agreement()
  }
  page.footers(p.shop)
  return page.doc.output('arraybuffer')
}
