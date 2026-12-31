import type { Art } from './art'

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

export const Drawing = ({ art }: { art: Art }) => (
  // SVG construit par art.ts, sans aucun texte venant de la base
  <svg viewBox="0 0 200 200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art.svg }} />
)
