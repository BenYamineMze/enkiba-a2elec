import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon } from './Icon'

interface LampProps { x: number; y: number; w: number; h: number; body: string; lit?: boolean }

/** Suspension : halo et faisceau (.lit) n'apparaissent qu'une fois allumée. */
function Lamp({ x, y, w, h, body, lit = false }: LampProps) {
  const r = w / 2
  return (
    <g className={lit ? 'lamp on' : 'lamp'} style={{ transformOrigin: `${x}px 0` }}>
      <g className="lit">
        <circle cx={x} cy={y + h + 40} r={w * 1.3} fill="url(#glo)" />
        <path d={`M${x - r + 14} ${y + h}L${x - w * 1.15} ${y + h + w * 2.3}H${x + w * 1.15}L${x + r - 14} ${y + h}z`} fill="url(#bm)" />
      </g>
      <path d={`M${x} -20V${y - w * 0.42}`} stroke="#07251a" strokeWidth="5" />
      <rect x={x - w * 0.17} y={y - w * 0.46} width={w * 0.34} height={w * 0.24} rx="7" fill="url(#wd)" />
      <rect x={x - w * 0.17} y={y - w * 0.24} width={w * 0.34} height={w * 0.26} fill={body} />
      <path fill={body} d={`M${x - r} ${y + h}C${x - r} ${y + h * 0.25} ${x - w * 0.36} ${y} ${x - w * 0.17} ${y}H${x + w * 0.17}C${x + w * 0.36} ${y} ${x + r} ${y + h * 0.25} ${x + r} ${y + h}z`} />
      <path d={`M${x - w * 0.39} ${y + h * 0.86}C${x - w * 0.38} ${y + h * 0.5} ${x - w * 0.3} ${y + h * 0.24} ${x - w * 0.19} ${y + h * 0.13}`} stroke="#fff" strokeOpacity=".55" strokeWidth={w * 0.035} fill="none" strokeLinecap="round" />
      <ellipse cx={x} cy={y + h} rx={r} ry={w * 0.085} fill="#5e7369" />
      <g className="lit">
        <ellipse cx={x} cy={y + h} rx={r - 4} ry={w * 0.072} fill="#fff6d4" />
        <circle cx={x} cy={y + h + 3} r={w * 0.115} fill="#fffdf3" />
      </g>
    </g>
  )
}

interface HeroProps { title: string; header: ReactNode; query: string; onQuery: (q: string) => void; onSearch: () => void }

/** Accueil dans la pénombre ; l'interrupteur allume toutes les lampes. */
export function Hero({ title, header, query, onQuery, onSearch }: HeroProps) {
  const [day, setDay] = useState(false)
  const [origin, setOrigin] = useState<CSSProperties>({})
  const hero = useRef<HTMLDivElement>(null)
  const plate = useRef<HTMLSpanElement>(null)

  const toggle = () => {
    // La lumière part de l'interrupteur
    const h = hero.current!.getBoundingClientRect()
    const p = plate.current!.getBoundingClientRect()
    setOrigin({ '--sx': `${p.left - h.left + p.width / 2}px`, '--sy': `${p.top - h.top + p.height / 2}px` } as CSSProperties)
    setDay(!day)
  }

  return (
    <div className={day ? 'hero day' : 'hero'} id="accueil" ref={hero} style={origin}>
      <svg className="lamps" viewBox="0 0 860 860" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        <Lamp x={735} y={210} w={190} h={130} body="url(#or)" />
        <Lamp x={190} y={150} w={160} h={112} body="url(#gr)" />
        <Lamp x={470} y={300} w={300} h={196} body="url(#ww)" lit />
      </svg>
      {header}
      <div className="say">
        <div>
          <h1 className={title.length > 24 ? 'longer' : undefined}>{title}</h1>
          <p>Les articles et les prix du magasin, à consulter avant de passer.</p>
          <form className="seek" role="search" onSubmit={(e) => { e.preventDefault(); onSearch() }}>
            <Icon name="search" />
            <input id="recherche" type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Chercher un article" aria-label="Chercher un article" />
            <button className="btn">Chercher</button>
          </form>
        </div>
        <button className="switch" type="button" aria-pressed={day} aria-label={day ? 'Éteindre les lampes' : 'Allumer toutes les lampes'} onClick={toggle}>
          <span className="plate" ref={plate}><span className="key" /></span>
          <span className="label">{day ? 'Éteindre' : 'Allumer'}</span>
        </button>
      </div>
    </div>
  )
}

/** Dégradés partagés par les lampes et les dessins d'articles : une seule fois par page. */
export const Gradients = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
    {([['wh', '#fff', '#d7dedb'], ['wd', '#e9c493', '#b98a55'], ['gr', '#7be3b6', '#34c98b', '#1c9a66'],
      ['or', '#ffbd8a', '#f0904a', '#c96a26'], ['ww', '#fff', '#eef3f1', '#bccac4']] as const).map(([id, ...stops]) => (
      <linearGradient key={id} id={id}>{stops.map((c, i) => <stop key={c} offset={i / (stops.length - 1)} stopColor={c} />)}</linearGradient>
    ))}
    <linearGradient id="bm" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ffe08a" stopOpacity=".75" /><stop offset="1" stopColor="#ffe08a" stopOpacity="0" /></linearGradient>
    <radialGradient id="glo"><stop stopColor="#ffeeb5" stopOpacity=".8" /><stop offset="1" stopColor="#ffeeb5" stopOpacity="0" /></radialGradient>
  </defs></svg>
)
