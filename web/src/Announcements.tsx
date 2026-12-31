import { useEffect, useState } from 'react'
import { Icon } from './Icon'

const DELAY_MS = 6000

/** Messages de la boutique, un à la fois. Toucher passe au suivant ; la souris ou le clavier dessus arrête le défilement. */
export function Announcements({ list }: { list: string[] }) {
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const several = list.length > 1
  const shown = at % list.length
  useEffect(() => {
    if (!several || held || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => setAt(shown + 1), DELAY_MS)
    return () => clearTimeout(timer)
  }, [several, held, shown])

  const inside = <>
    <span className="horn"><Icon name="horn" /></span>
    {/* Tous dans la même case : la hauteur ne bouge pas d'un message à l'autre */}
    <span className="texts">{list.map((text, i) => <span key={i} className={i === shown ? 'now' : undefined} aria-hidden={i !== shown}>{text}</span>)}</span>
  </>
  if (!several) return <p className="news">{inside}</p>
  return (
    <button
      className="news" type="button" title="Annonce suivante" onClick={() => setAt(shown + 1)}
      onPointerEnter={(e) => setHeld(e.pointerType === 'mouse')} onPointerLeave={() => setHeld(false)}
      onFocus={(e) => setHeld(e.target.matches(':focus-visible'))} onBlur={() => setHeld(false)}
    >
      {inside}
      <span className="dots" aria-hidden="true">{list.map((_, i) => <i key={i} className={i === shown ? 'now' : undefined} />)}</span>
    </button>
  )
}
