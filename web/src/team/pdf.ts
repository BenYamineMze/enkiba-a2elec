import { jsPDF } from 'jspdf'
import { formatPrice, initials } from '../format'
import { wrap, type Paper } from './documents'
// Plus Jakarta Sans de l'app Android, réduite aux caractères latins (pyftsubset), dans le code : le PDF se crée sans réseau
import bold from './fonts/bold.ttf?inline'
import medium from './fonts/medium.ttf?inline'
import regular from './fonts/regular.ttf?inline'
import { clientName, shortDate } from './quotes'

// Mise en page A4 des factures et devis : la même que pdf/EnkibaPdf.kt dans l'app Android.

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
const moment = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}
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
  header({ shop }: Paper, title: string, right: string[]) {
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
  table(lines: Paper['lines']) {
    const pad = 8, size = 9, step = size + 3
    const first = INNER * 0.52
    const columns: [string, number, Align][] = [
      ['Article', M + pad, 'left'], ['Qté', M + first + INNER * 0.05, 'center'], ['Prix unitaire', M + INNER * 0.81 - pad, 'right'], ['Total', W - M - pad, 'right'],
    ]
    const titles = () => {
      this.rect(M, this.y, INNER, 20, C.pastel, 7)
      for (const [t, x, align] of columns) this.text(t, x, this.y + 13.5, { size: 8.5, color: C.onGreen, weight: 'medium', align })
      this.y += 24
    }
    titles()
    this.onBreak = () => { this.y += 4; titles() }
    lines.forEach((l, i) => {
      const deal = l.unit !== l.list
      const names = this.wrap(l.name, first - 2 * pad, { size }, 3)
      const h = 13 + Math.max(names.length + (l.returned > 0 ? 1 : 0), deal ? 2 : 1) * step
      this.ensure(h)
      if (i % 2 === 1) this.rect(M, this.y - 2, INNER, h, C.zebra)
      let y = this.y + step
      for (const n of names) { this.text(n, M + pad, y, { size }); y += step }
      if (l.returned > 0) this.text(`${l.returned} retourné${l.returned > 1 ? 's' : ''}`, M + pad, y, { size: 7.5, color: C.orange })
      const base = this.y + step
      const cells = [String(l.quantity), formatPrice(l.unit), formatPrice(l.total)]
      cells.forEach((t, c) => this.text(t, columns[c + 1]![1], base, { size, align: columns[c + 1]![2] }))
      if (deal) {
        const ink: Ink = { size: 7.5, color: C.strike, align: 'right' }
        const x = columns[2]![1], t = formatPrice(l.list)
        this.text(t, x, base + step, ink)
        this.line(x - this.measure(t, ink), base + step - 2.6, x, C.strike)
      }
      this.y += h
      this.line(M, this.y - 2, W - M)
    })
    this.onBreak = null
    this.y += 8
  }

  /** Montants et encadré vert à droite, texte libre à gauche. */
  totals(lines: [string, string][], label: string, amount: number, notes: string[]) {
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
    this.text(kmf(amount), W - M - 11, y + 19, { size: 13, color: C.onGreen, weight: 'bold', align: 'right' })
    y += 40
    this.text(eur(amount), W - M, y, { ...small, align: 'right' })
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
  footers({ shop }: Paper) {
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

export function renderPaper(p: Paper): ArrayBuffer {
  const doc = new jsPDF({ unit: 'pt', format: [W, H], compress: true, putOnlyUsedFonts: true })
  const page = new Page(doc)
  const invoice = p.kind === 'invoice'
  const title = invoice ? 'Facture' : 'Devis'
  doc.setProperties({ title: `${title} ${p.ref}`, author: p.shop.name, creator: 'Enkiba' })
  doc.setLanguage('fr')
  page.header(p, title, [`N° ${p.ref}`, moment(p.date), ...(p.validUntil ? [`Valable jusqu'au ${shortDate(p.validUntil)}`] : [])])
  const { client } = p
  page.cards(
    invoice ? 'Facturé à' : 'Devis pour',
    client ? [clientName(client) || 'Client', ...filled(client.address, filled(client.phone, client.email).join(' · '))] : ['Client de passage'],
    [
      ...(invoice ? [['Paiement', p.payment ?? '—'], ['Vendeur', p.seller]] : [['Établi par', p.seller], ...(p.validUntil ? [['Validité', shortDate(p.validUntil)]] : [])]) as [string, string][],
      ['Boutique', p.shop.name],
    ],
  )
  page.table(p.lines)
  const struck = p.lines.some((l) => l.unit !== l.list) ? ['Prix barré : prix catalogue avant remise.'] : []
  if (invoice) {
    page.totals([['Sous-total', kmf(p.total)], ...(p.refunded > 0 ? [['Remboursé (retours)', `− ${kmf(p.refunded)}`] as [string, string]] : [])],
      'Net à payer', p.total - p.refunded, [...struck, 'Merci pour votre achat.'])
  } else {
    const limit = p.validUntil ? [`Ce devis est valable jusqu'au ${shortDate(p.validUntil)}. Au-delà, les prix et la disponibilité peuvent changer.`] : []
    page.totals([], 'Total du devis', p.total, [...filled(p.notes), ...struck, ...limit])
    page.agreement()
  }
  page.footers(p)
  return doc.output('arraybuffer')
}
