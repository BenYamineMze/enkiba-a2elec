import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Announcements } from './Announcements'
import { Icon } from './Icon'
import { COVER } from './photos'

interface HeroProps { title: string; news: string[]; header: ReactNode; query: string; onQuery: (q: string) => void; onSearch: () => void }

/** Accueil éclairé ; l'interrupteur éteint et rallume les lampes de la photo. */
export function Hero({ title, news, header, query, onQuery, onSearch }: HeroProps) {
  const [day, setDay] = useState(true)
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
      {/* Même photo deux fois : dans la pénombre, puis éclairée depuis l'interrupteur */}
      <div className="scene dim"><img src={COVER} alt="" fetchPriority="high" /></div>
      <div className="scene lights"><img src={COVER} alt="" /></div>
      {header}
      <div className="say">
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
        <button className="switch" type="button" aria-pressed={day} aria-label={day ? 'Éteindre les lampes' : 'Allumer les lampes'} onClick={toggle}>
          <span className="plate" ref={plate}><span className="key" /></span>
          <span className="label">{day ? 'Éteindre' : 'Allumer'}</span>
        </button>
      </div>
    </div>
  )
}
