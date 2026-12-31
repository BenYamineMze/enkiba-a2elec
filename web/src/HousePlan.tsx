import './house.css'
import type { Project } from './projects'
import { HouseDrawing } from './HouseDrawing'
import { HouseIcon } from './HouseIcon'

interface Props { list: Project[]; picked: Project; onPick: (id: string) => void }

/** Maison et ses points à toucher. Commune au site et à l'aperçu de l'app de l'équipe. */
export function HousePlan({ list, picked, onPick }: Props) {
  // Toucher une pièce passe d'un de ses projets à l'autre
  const pickIn = (piece: string) => {
    const here = list.filter((p) => p.place.piece === piece)
    const next = here[(here.findIndex((p) => p.id === picked.id) + 1) % here.length]
    if (next) onPick(next.id)
  }
  return (
    <div className="plan">
      <HouseDrawing lit={picked.place.piece} project={picked.id} shown={list.map((p) => p.id)} ready={list.map((p) => p.place.piece)} onPick={pickIn} />
      {/* Les mêmes choix que la liste d'à côté, elle seule au clavier */}
      {list.map((p) => (
        <button key={p.id} type="button" className={`spot${p.id === picked.id ? ' on' : ''}${p.own ? ' own' : ''}`} tabIndex={-1} aria-hidden="true" onClick={() => onPick(p.id)}
          style={{ left: `${p.place.at[0] / 7.6}%`, top: `${p.place.at[1] / 5.4}%` }}>{p.own && <HouseIcon name={p.icon} size={16} />}</button>
      ))}
    </div>
  )
}
