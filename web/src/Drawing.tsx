import type { Art } from './art'

/** Dégradés partagés par les dessins d'articles : une seule fois par page. */
export const Gradients = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
    {([['wh', '#fff', '#d7dedb'], ['wd', '#e9c493', '#b98a55'], ['gr', '#7be3b6', '#34c98b', '#1c9a66'],
      ['or', '#ffbd8a', '#f0904a', '#c96a26'], ['ww', '#fff', '#eef3f1', '#bccac4']] as const).map(([id, ...stops]) => (
      <linearGradient key={id} id={id}>{stops.map((c, i) => <stop key={c} offset={i / (stops.length - 1)} stopColor={c} />)}</linearGradient>
    ))}
    {/* Alimentation et vêtements (goods.ts, Scene.tsx) */}
    <linearGradient id="lit"><stop stopColor="#fff" stopOpacity=".32" /><stop offset=".38" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopOpacity=".27" /></linearGradient>
    <linearGradient id="down" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".16" /><stop offset="1" stopOpacity=".2" /></linearGradient>
    <radialGradient id="glow"><stop stopColor="#ffdf9a" stopOpacity=".75" /><stop offset="1" stopColor="#ffdf9a" stopOpacity="0" /></radialGradient>
    <pattern id="flowers" width="17" height="17" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
      <g fill="#fff" fillOpacity=".8">{[[5, 3], [5, 8], [2.5, 5.5], [7.5, 5.5]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" />)}<circle cx="13.5" cy="13.5" r="1.4" /></g>
      <circle cx="5" cy="5.5" r="1.3" fill="#ffc62e" />
    </pattern>
    <pattern id="stripes" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 0v7" stroke="#fff" strokeOpacity=".55" strokeWidth="1.3" /></pattern>
    <linearGradient id="bm" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ffe08a" stopOpacity=".75" /><stop offset="1" stopColor="#ffe08a" stopOpacity="0" /></linearGradient>
  </defs></svg>
)

export const Drawing = ({ art }: { art: Art }) => (
  // SVG construit par art.ts, sans aucun texte venant de la base
  <svg viewBox="0 0 200 200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art.svg }} />
)
