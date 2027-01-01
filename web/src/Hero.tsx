import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Announcements } from './Announcements'
import { Icon } from './Icon'
import { COVER } from './photos'
import { Scene } from './Scene'
import type { Trade } from './trades'

interface HeroProps { trade: Trade; title: string; news: string[]; header: ReactNode; query: string; onQuery: (q: string) => void; onSearch: () => void }

const Words = ({ title, news, query, onQuery, onSearch }: Omit<HeroProps, 'trade' | 'header'>) => (
  <div className="words">
    {news.length > 0 && <Announcements list={news} />}
    <h1 className={title.length > 24 ? 'longer' : undefined}>{title}</h1>
    <p>Les articles et les prix du magasin, à consulter avant de passer.</p>
    <form className="seek" role="search" onSubmit={(e) => { e.preventDefault(); onSearch() }}>
      <Icon name="search" />
      <input id="recherche" type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Chercher un article" aria-label="Chercher un article" />
      <button className="btn">Chercher</button>
    </form>
  </div>
)

/** Accueil de la boutique : sa devanture dessinée, ou l'ampoule pour l'électricité. */
export function Hero({ trade, header, ...words }: HeroProps) {
  if (trade === 'electrical') return <Bulb header={header} {...words} />
  return (
    <div className="hero front" id="accueil">
      {header}
      <div className="say"><Words {...words} /></div>
      <div className="stage"><Scene trade={trade} /></div>
    </div>
  )
}

/** Accueil dans la pénombre ; l'interrupteur allume l'ampoule de la photo. */
function Bulb({ header, ...words }: Omit<HeroProps, 'trade'>) {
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
      {/* La même ampoule éteinte, puis allumée par-dessus en partant de l'interrupteur */}
      <div className="scene"><img src={COVER.off} alt="" fetchPriority="high" /></div>
      <div className="scene lights"><img src={COVER.on} alt="" /></div>
      {header}
      <div className="say">
        <Words {...words} />
        <button className="switch" type="button" aria-pressed={day} aria-label={day ? "Éteindre l'ampoule" : "Allumer l'ampoule"} onClick={toggle}>
          <span className="plate" ref={plate}><span className="key" /></span>
          <span className="label">{day ? 'Éteindre' : 'Allumer'}</span>
        </button>
      </div>
    </div>
  )
}
