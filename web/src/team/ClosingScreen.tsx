import { useState } from 'react'
import { formatPrice } from '../format'
import { accountingFile, closingDays, closingReport, endOf, filePart, lastDay } from './accounting'
import { closePeriod, downloadClosing, loadClosings, reopenPeriod, uploadClosing, type Closing } from './admin'
import type { Ready } from './documents'
import type { ShopInfo } from './model'
import type { ShopTables } from './outbox'
import { shortDate } from './quotes'
import { UserError } from './rules'
import { salesIn, sumOf } from './stats'
import { Confirm, Field, Header, Remote, Sheet, type Question } from './ui'
import type { ShopState } from './useShop'
import { XLSX_TYPE } from './xlsx'

const PDF_TYPE = 'application/pdf'
const s = (n: number) => (n > 1 ? 's' : '')

/** Clôture de période : les ventes anciennes sont archivées, avec un classeur Excel et un PDF gardés sur le serveur. */
export function ClosingScreen({ shop, data, info, onToast, onFile }: { shop: ShopState; data: ShopTables; info: ShopInfo; onToast: (message: string) => void; onFile: (f: Ready) => void }) {
  const [choosing, setChoosing] = useState(false)
  const [question, setQuestion] = useState<Question | null>(null)
  const nameOf = (day: string, ext: string) => `Cloture_${filePart(info.name)}_${day}.${ext}`

  const close = async (day: string, reload: () => Promise<void>) => {
    // Tout doit être envoyé avant : une vente de la période manquerait au classeur
    const fresh = await shop.syncNow()
    if (fresh.pending.length > 0) throw new UserError("Des écritures n'ont pas encore été envoyées. Réessayez dans un instant.")
    const end = endOf(day), id = crypto.randomUUID()
    const excel = new Blob([accountingFile(fresh.data, shop.people, info.name, `Jusqu'au ${shortDate(day)} inclus`, { start: 0, end: end.getTime() })], { type: XLSX_TYPE })
    const { renderPaper } = await import('./pdf')
    const pdf = new Blob([renderPaper(closingReport(fresh.data, info, day))], { type: PDF_TYPE })
    // Les fichiers d'abord : sans eux, rien n'est archivé
    await Promise.all([uploadClosing(info.id, id, 'xlsx', excel), uploadClosing(info.id, id, 'pdf', pdf)])
    await closePeriod(id, info.id, end)
    shop.refresh()
    void reload()
    onToast('Période clôturée')
    onFile({ kind: 'file', title: 'Clôture', info: `Jusqu'au ${shortDate(day)}`, file: nameOf(day, 'xlsx'), message: `Clôture de ${info.name} jusqu'au ${shortDate(day)}`, load: async () => excel })
  }
  const pick = (day: string, reload: () => Promise<void>) => {
    const sales = salesIn(data, { start: 0, end: endOf(day).getTime() })
    setQuestion({
      title: `Clôturer jusqu'au ${shortDate(day)} inclus ?`, action: 'Clôturer', job: () => close(day, reload),
      text: sales.length === 0
        ? 'Aucune vente avant cette date sur cet appareil. La clôture marquera seulement la période comme close.'
        : `${sales.length} vente${s(sales.length)} (${formatPrice(sumOf(sales, (x) => x.net))} KMF net) ${sales.length > 1 ? 'seront archivées avec leurs' : 'sera archivée avec ses'} retours, ainsi que les devis clos. Un classeur Excel et un PDF seront gardés sur le serveur. Vous pourrez rouvrir cette clôture. Une connexion est nécessaire.`,
    })
  }
  const reopen = (c: Closing, reload: () => Promise<void>) => setQuestion({
    title: 'Rouvrir cette clôture ?', action: 'Rouvrir',
    text: `${c.sales_count} vente${s(c.sales_count)} archivée${s(c.sales_count)} ${c.sales_count > 1 ? 'reviendront' : 'reviendra'} dans l'historique et les statistiques de toute l'équipe. Les fichiers restent sur le serveur.`,
    job: async () => { await reopenPeriod(c.id); shop.refresh(); void reload(); onToast('Clôture rouverte') },
  })
  const open = (c: Closing, ext: 'xlsx' | 'pdf') => {
    const day = lastDay(c.closed_until)
    onFile({ kind: 'file', title: 'Clôture', info: `Jusqu'au ${shortDate(day)}`, file: nameOf(day, ext), message: `Clôture de ${info.name} jusqu'au ${shortDate(day)}`, load: () => downloadClosing(info.id, c.id, ext) })
  }
  return <>
    <Header title="Clôture de période" back="#stats" />
    <section className="panel">
      <h2>Repartir de zéro sans rien perdre</h2>
      <p>Les ventes, retours et devis clos d'avant la date choisie sont archivés : ils quittent l'historique, les statistiques et les appareils, mais restent sur le serveur. Le catalogue et le stock ne changent pas.</p>
    </section>
    <Remote load={() => loadClosings(info.id)}>{(closings, reload) => {
      // Seule la plus récente clôture active se rouvre
      const active = closings.find((c) => !c.reopened_at)
      return <>
        <button className="btn" type="button" onClick={() => setChoosing(true)}>Clôturer une période</button>
        {closings.length === 0 && <p className="none">Aucune clôture pour l'instant.</p>}
        {closings.map((c) => (
          <section className="panel" key={c.id}>
            <p className="line"><b>Jusqu'au {shortDate(lastDay(c.closed_until))}</b><span className={`chip${c.reopened_at ? ' wait' : ''}`}>{c.reopened_at ? 'Rouverte' : 'Archivée'}</span></p>
            <p>{c.sales_count} vente{s(c.sales_count)} archivée{s(c.sales_count)} · clôturée le {new Date(c.created_at).toLocaleDateString('fr-FR')}</p>
            <p className="actions">
              <button className="link" type="button" onClick={() => open(c, 'xlsx')}>Classeur Excel</button>
              <button className="link" type="button" onClick={() => open(c, 'pdf')}>PDF</button>
              {c === active && <button className="link error" type="button" onClick={() => reopen(c, reload)}>Rouvrir</button>}
            </p>
          </section>
        ))}
        {choosing && <DaySheet after={active ? lastDay(active.closed_until) : ''} onPick={(day) => pick(day, reload)} onClose={() => setChoosing(false)} />}
        {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
      </>
    }}</Remote>
  </>
}

/** `after` : fin de la dernière clôture ; seules les dates suivantes sont acceptées. */
function DaySheet({ after, onPick, onClose }: { after: string; onPick: (day: string) => void; onClose: () => void }) {
  const [days] = useState(closingDays)
  const [day, setDay] = useState('')
  const valid = /^\d{4}-\d\d-\d\d$/.test(day) && day > after && day <= days.yesterday
  return (
    <Sheet label="Clôturer jusqu'au…" onClose={onClose}>
      {(close) => {
        const choose = (d: string) => { close(); onPick(d) }
        return <>
          <h1>Clôturer jusqu'au…</h1>
          <div className="group">
            {days.month > after && <button type="button" onClick={() => choose(days.month)}><span className="label">Fin du mois dernier</span><small>{shortDate(days.month)}</small></button>}
            {days.year > after && days.year !== days.month && <button type="button" onClick={() => choose(days.year)}><span className="label">Fin de l'année dernière</span><small>{shortDate(days.year)}</small></button>}
          </div>
          <form className="field" onSubmit={(e) => { e.preventDefault(); if (valid) choose(day) }}>
            <Field label="Autre date" type="date" max={days.yesterday} value={day} onChange={setDay} hint={after ? `Après le ${shortDate(after)}, et avant aujourd'hui.` : "Avant aujourd'hui."} />
            <button className="btn" disabled={!valid}>Choisir cette date</button>
          </form>
        </>
      }}
    </Sheet>
  )
}
