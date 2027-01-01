import { useMemo, useState } from 'react'
import { formatPrice } from '../format'
import { accountingFile, filePart } from './accounting'
import type { Ready } from './documents'
import { formatCompact } from './figures'
import { Icon } from './icons'
import type { People, ShopInfo } from './model'
import type { ShopTables } from './outbox'
import { lastMonths, linesIn, marginStats, monthKey, monthLabel, monthName, monthShort, monthStats, rangeOf, salesIn, stockLines, stockValue, type Month } from './stats'
import { Header, Segmented, Sheet, useMore } from './ui'
import { XLSX_TYPE } from './xlsx'

const MONTHS = 5
const compact = (n: number) => formatCompact(n, formatPrice)
const s = (n: number) => (n > 1 ? 's' : '')

export function Stats({ data, shop, people, onFile }: { data: ShopTables; shop: ShopInfo; people: People; onFile: (f: Ready) => void }) {
  const [months] = useState(() => lastMonths(MONTHS))
  const [key, setKey] = useState(monthKey(months.at(-1)!))
  const [exporting, setExporting] = useState(false)
  const month = months.find((m) => monthKey(m) === key)!
  const { stats, margin } = useMemo(() => {
    const range = rangeOf(month)
    return { stats: monthStats(salesIn(data, range)), margin: marginStats(linesIn(data, range)) }
  }, [data, month])
  const value = useMemo(() => stockValue(data.products, data.product_costs), [data])
  const stock = useMemo(() => stockLines(data.products), [data])
  const low = data.products.filter((p) => p.quantity <= p.low_stock_threshold).length
  const [shown, more] = useMore(stock, '')
  const name = monthName(month)
  const exportMonth = (m: Month) => onFile({
    kind: 'file', title: 'Export comptable', info: monthLabel(m), file: `Export_${filePart(shop.name)}_${monthKey(m)}.xlsx`, message: `Export comptable de ${shop.name}, ${monthName(m)} ${m.year}`,
    load: async () => new Blob([accountingFile(data, people, shop.name, `${monthName(m)} ${m.year}`, rangeOf(m))], { type: XLSX_TYPE }),
  })
  return <>
    <Header title="Statistiques" subtitle="Toute la boutique" />
    <div className="choices">
      <a href="#cloture">Clôture</a>
      <button type="button" onClick={() => setExporting(true)}>Export Excel</button>
    </div>
    <Segmented label="Mois" value={key} onChange={setKey} options={Object.fromEntries(months.map((m) => [monthKey(m), monthShort(m)]))} />
    <section className="panel mid">
      <Gauge cash={stats.cash} transfer={stats.transfer} net={stats.net} />
      <p className="amount">{compact(stats.net)} <small>KMF</small></p>
      <p>encaissés en {name}</p>
      <p className="legend"><span className="split"><i className="dot cash" />Espèces {compact(stats.cash)}</span><span className="split"><i className="dot" />Virement {compact(stats.transfer)}</span></p>
      <p>{stats.count === 0 ? 'Aucune vente ce mois-ci' : `${stats.count} vente${s(stats.count)} · panier moyen ${formatPrice(stats.average)} KMF`}</p>
    </section>
    <section className="panel">
      <h2>Marge brute</h2>
      {margin.known
        ? <>
          <p className="line"><b className={`amount${margin.margin < 0 ? ' error' : ''}`}>{compact(margin.margin)} <small>KMF</small></b>{margin.rate !== null && <b>{Math.round(margin.rate * 100)} % du chiffre</b>}</p>
          <h3>Ceux qui rapportent le plus</h3>
          <ul className="tops">{margin.top.map((p) => <li key={p.id}><span>{p.name}</span><small>× {p.coveredSold}</small><b>{formatPrice(p.margin)}</b></li>)}</ul>
        </>
        : <p>{margin.missing > 0 ? `Aucune vente de ${name} n'a de prix d'achat : saisissez-les dans les fiches des articles.` : `Aucune vente en ${name}.`}</p>}
      {margin.missing > 0 && <Missing text={`${margin.missing} ligne${s(margin.missing)} de vente sans prix d'achat (${formatPrice(margin.missingRevenue)} KMF), non comptée${s(margin.missing)}`} />}
    </section>
    <section className="panel">
      <h2>Encaissé par jour <small>en KMF</small></h2>
      {stats.days.length === 0 && <p>Aucune vente en {name}.</p>}
      <ul className="bars">
        {stats.days.map((d) => (
          <li key={d.day} className={d === stats.best && stats.days.length > 1 ? 'best' : undefined}>
            <span>{d.label}</span><i><i style={{ width: `${Math.max(0, d.total / Math.max(1, stats.best?.total ?? 1)) * 100}%` }} /></i><b>{formatPrice(d.total)}</b>
          </li>
        ))}
      </ul>
      {stats.days.length > 1 && <small>En orange : le meilleur jour du mois</small>}
    </section>
    <section className="panel">
      <h2>Valeur du stock</h2>
      <dl><div><dt>Au prix de vente</dt><dd>{compact(value.sale)} KMF</dd></div><div><dt>Au prix d'achat</dt><dd>{compact(value.cost)} KMF</dd></div></dl>
      {value.missing > 0 && <Missing text={`${value.missing} article${s(value.missing)} sans prix d'achat, non compté${s(value.missing)} au prix d'achat`} />}
    </section>
    <section>
      <h2>État du stock{low > 0 && ` · ${low} en alerte`}</h2>
      {stock.length === 0 && <p className="none">Aucun article dans le catalogue.</p>}
      <ul className="sales">
        {shown.map(({ product: p, total, percent }) => (
          <li key={p.id}>
            <a className="gone" href={`#produit/${p.id}`}>
              <span className="line"><b>{p.name}</b><b>{percent} %</b></span>
              <i className={percent < 40 ? 'red' : percent < 60 ? 'orange' : undefined}><i style={{ width: `${percent}%` }} /></i>
              <small className={p.quantity <= p.low_stock_threshold ? 'low' : undefined}>{p.quantity <= p.low_stock_threshold && 'Stock faible · '}Restant {p.quantity} / {total}</small>
            </a>
          </li>
        ))}
      </ul>
    </section>
    {more}
    {exporting && <ExportSheet months={months} initial={key} onExport={exportMonth} onClose={() => setExporting(false)} />}
  </>
}

/** Demi-jauge : virements à gauche, espèces à la suite. Les montants sont écrits dessous. */
function Gauge({ cash, transfer, net }: { cash: number; transfer: number; net: number }) {
  const share = (n: number) => (net <= 0 ? 0 : Math.min(1, Math.max(0, n / net)))
  const t = share(transfer) * 100, c = share(cash) * 100
  const gap = t > 0 && c > 0 ? 1 : 0
  const arc = 'M14 104a90 90 0 0 1 180 0'
  return (
    <svg className="gauge" viewBox="0 0 208 114" role="img" aria-label={`Espèces ${formatPrice(cash)} KMF, virement ${formatPrice(transfer)} KMF`}>
      <path d={arc} />
      {t > 0 && <path className="transfer" d={arc} pathLength={100} strokeDasharray={`${Math.max(0, t - gap)} 200`} />}
      {c > 0 && <path className="cash" d={arc} pathLength={100} strokeDasharray={`${Math.max(0, c - gap)} 200`} strokeDashoffset={-(t + gap)} />}
    </svg>
  )
}

const Missing = ({ text }: { text: string }) => <a className="notice" href="#produits/sans-prix"><span>{text}</span><Icon name="chevron" size={20} /></a>

function ExportSheet({ months, initial, onExport, onClose }: { months: Month[]; initial: string; onExport: (m: Month) => void; onClose: () => void }) {
  const [key, setKey] = useState(initial)
  return (
    <Sheet label="Export comptable" onClose={onClose}>
      {(close) => <>
        <h1>Export comptable</h1>
        <p>Classeur Excel : synthèse, ventes, lignes, retours, stock et marge.</p>
        <fieldset className="group">
          <legend className="hidden">Mois</legend>
          {[...months].reverse().map((m) => (
            <label key={monthKey(m)}><input type="radio" name="month" checked={key === monthKey(m)} onChange={() => setKey(monthKey(m))} /><span className="label">{monthLabel(m)}</span></label>
          ))}
        </fieldset>
        <button className="btn" type="button" onClick={() => { close(); onExport(months.find((m) => monthKey(m) === key)!) }}>Créer le classeur</button>
      </>}
    </Sheet>
  )
}
