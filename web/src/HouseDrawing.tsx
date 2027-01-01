import { useId, type ReactNode } from 'react'

// Maison en coupe, la nuit. Chaque forme garde sa vraie couleur dans --c : la pièce choisie
// s'allume, les autres restent dans la pénombre (voir house.css). Certains objets n'apparaissent
// qu'avec leur projet : moulure, spots, gaine sous le toit…

type Color = { c: string }
const paint = (c: string) => ({ '--c': c }) as Record<string, string>
const Box = ({ at: [x, y, width, height], c, r }: Color & { at: [number, number, number, number]; r: number }) =>
  <rect className="o" style={paint(c)} {...{ x, y, width, height }} rx={r} />
const Dot = ({ at: [cx, cy], c, r }: Color & { at: [number, number]; r: number }) => <circle className="o" style={paint(c)} {...{ cx, cy, r }} />
const Shape = ({ d, c }: Color & { d: string }) => <path className="o" style={paint(c)} d={d} />

/** `lit` : pièce allumée ; `ready` : pièces à toucher ; `project` : projet choisi ; `shown` : projets affichés. */
interface Props { lit: string; ready: string[]; project: string; shown: string[]; onPick: (id: string) => void }
interface PieceProps extends Props { id: string; at: [number, number, number, number]; wall: string; floor: string; children: ReactNode }

function Piece({ id, at: [x, y, w, h], wall, floor, lit, ready, onPick, children }: PieceProps) {
  const usable = ready.includes(id), clip = useId()
  return (
    <g className={`piece${lit === id ? ' on' : ''}${usable ? ' usable' : ''}`} onClick={usable ? () => onPick(id) : undefined}>
      <clipPath id={clip}><rect x={x} y={y} width={w} height={h} rx="8" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <Box at={[x, y, w, h]} c={wall} r={0} />
        {children}
        <Box at={[x, y + h - 12, w, 12]} c={floor} r={0} />
      </g>
    </g>
  )
}

/** Décor seulement : les boutons accessibles sont posés par-dessus (House.tsx). */
export const HouseDrawing = (props: Props) => (
  <svg viewBox="0 0 760 540" aria-hidden="true">
    <g fill="#fff" opacity=".55">{[[70, 60], [160, 28], [560, 46], [726, 120], [28, 136], [640, 22]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" />)}</g>
    <path fill="#fff4d6" d="M690 40a26 26 0 1 0 22 40 22 22 0 1 1-22-40z" />
    <ellipse cx="380" cy="506" rx="372" ry="20" fill="#124d34" />
    <Outside {...props} />
    <path fill="#d9743a" d="M556 60h40v72h-40z" />
    <path fill="#f0904a" stroke="#f0904a" strokeWidth="16" strokeLinejoin="round" d="M42 170L380 40l338 130z" />
    {props.shown.includes('gaine') ? <Attic {...props} /> : <>
      <circle cx="380" cy="116" r="25" fill="#eaf4ef" /><circle cx="380" cy="116" r="18" fill="#0f4630" />
      <path d="M380 98v36M362 116h36" stroke="#eaf4ef" strokeWidth="4" />
    </>}
    <rect x="60" y="172" width="640" height="332" rx="14" fill="#eaf4ef" />
    <Piece id="chambre" at={[74, 186, 300, 140]} wall="#ece7fb" floor="#d9a566" {...props}>
      <Box at={[150, 204, 58, 38]} c="#ffffff" r={4} />
      <Shape d="M154 238l16-18 12 11 8-7 14 14z" c="#34c98b" />
      {props.shown.includes('moulure') && <>
        <Box at={[74, 192, 262, 8]} c="#ffffff" r={2} /><Box at={[74, 198, 262, 2]} c="#b9bcc9" r={0} />
        <Box at={[226, 192, 8, 40]} c="#ffffff" r={1} /><Box at={[232, 200, 2, 32]} c="#b9bcc9" r={0} />
        <Box at={[218, 230, 24, 24]} c="#ffffff" r={5} /><Dot at={[226, 242]} c="#17241f" r={2.4} /><Dot at={[234, 242]} c="#17241f" r={2.4} />
      </>}
      <Box at={[98, 238, 12, 76]} c="#d9a566" r={4} />
      <Box at={[106, 276, 142, 26]} c="#ffffff" r={8} />
      <Box at={[114, 262, 42, 20]} c="#fde9d9" r={8} />
      <Box at={[166, 270, 84, 32]} c="#f0904a" r={9} />
      <Box at={[110, 302, 6, 12]} c="#d9a566" r={1} />
      <Box at={[238, 302, 6, 12]} c="#d9a566" r={1} />
      <Box at={[262, 282, 42, 32]} c="#d9a566" r={4} />
      <Box at={[278, 294, 10, 4]} c="#17241f" r={2} />
      <Box at={[280, 262, 6, 20]} c="#17241f" r={2} />
      <Shape d="M270 262l6-22h14l6 22z" c="#ffd25e" />
      <path className="ray" d="M270 262h26l22 54h-70z" />
      <Box at={[322, 272, 22, 22]} c="#ffffff" r={6} />
      <Dot at={[329, 283]} c="#17241f" r={2.4} />
      <Dot at={[337, 283]} c="#17241f" r={2.4} />
    </Piece>
    <Piece id="bureau" at={[386, 186, 300, 140]} wall="#e2eefb" floor="#d9a566" {...props}>
      <Box at={[624, 206, 48, 108]} c="#d9a566" r={4} />
      <Box at={[630, 212, 7, 26]} c="#1f4e86" r={1} />
      <Box at={[639, 216, 7, 22]} c="#f0904a" r={1} />
      <Box at={[648, 212, 7, 26]} c="#34c98b" r={1} />
      <Box at={[657, 216, 7, 22]} c="#4a3393" r={1} />
      <Box at={[630, 246, 7, 26]} c="#1f4e86" r={1} />
      <Box at={[639, 250, 7, 22]} c="#f0904a" r={1} />
      <Box at={[648, 246, 7, 26]} c="#34c98b" r={1} />
      <Box at={[657, 250, 7, 22]} c="#4a3393" r={1} />
      <Box at={[628, 240, 40, 4]} c="#ffffff" r={1} />
      <Box at={[628, 274, 40, 4]} c="#ffffff" r={1} />
      <Box at={[632, 284, 32, 22]} c="#e2eefb" r={3} />
      <Box at={[470, 266, 138, 9]} c="#d9a566" r={3} />
      <Box at={[478, 275, 6, 40]} c="#d9a566" r={1} />
      <Box at={[594, 275, 6, 40]} c="#d9a566" r={1} />
      <Box at={[504, 212, 78, 46]} c="#17241f" r={6} />
      <rect className="o" style={paint('#7cc4ff')} x="509" y="217" width="68" height="36" rx="3" />
      <Box at={[539, 258, 8, 8]} c="#17241f" r={1} />
      <Shape d="M518 243l14-12 11 8 16-15 9 9v11h-50z" c="#ffffff" />
      <Shape d="M426 262h34a7 7 0 0 1 7 7v24h-34a7 7 0 0 1-7-7z" c="#4a3393" />
      <Box at={[443, 293, 6, 22]} c="#17241f" r={1} />
      <Box at={[430, 310, 32, 5]} c="#17241f" r={2} />
      <path className="wire" d="M419 306v6h120v-46" />
      {props.shown.includes('rallonge') && <>
        <path className="cord" d="M590 306c14 0 12-10 26-10" /><Box at={[540, 299, 50, 13]} c="#ffffff" r={4} />
        {[551, 565, 579].map((x) => <Dot key={x} at={[x, 305.5]} c="#17241f" r={2.6} />)}
      </>}
      <Box at={[408, 284, 22, 22]} c="#ffffff" r={6} />
      <Box at={[414, 291, 10, 8]} c="#17241f" r={1.5} />
    </Piece>
    <Piece id="salon" at={[74, 338, 226, 152]} wall="#fff1c9" floor="#e9c493" {...props}>
      <Box at={[98, 366, 46, 34]} c="#ffffff" r={4} />
      <Dot at={[121, 383]} c="#f0904a" r={9} />
      <Box at={[262, 392, 14, 18]} c="#ffffff" r={4} />
      <Box at={[266, 396, 6, 10]} c="#f0904a" r={2} />
      {props.shown.includes('lumiere') && [106, 146, 230, 272].map((x) => <g key={x}>
        <path className={props.project === 'lumiere' ? 'ray' : 'ray never'} d={`M${x - 8} 344h16l22 144h-60z`} /><Box at={[x - 11, 338, 22, 6]} c="#ffffff" r={2} />
      </g>)}
      <path className={props.project === 'lumiere' ? 'ray never' : 'ray'} d="M160 404h54l44 84H116z" />
      <path d="M187 336v36" stroke="#07251a" strokeWidth="4" />
      <Box at={[180, 368, 14, 10]} c="#d9a566" r={3} />
      <Shape d="M160 404c0-16 9-27 20-27h14c11 0 20 11 20 27z" c="#34c98b" />
      <ellipse className="bulb" cx="187" cy="404" rx="25" ry="5" />
      <Box at={[100, 424, 160, 34]} c="#1f4e86" r={14} />
      <Box at={[92, 438, 22, 36]} c="#2d66aa" r={9} />
      <Box at={[246, 438, 22, 36]} c="#2d66aa" r={9} />
      <Box at={[108, 446, 144, 24]} c="#3f7cc4" r={8} />
      <Box at={[126, 428, 30, 22]} c="#ffd25e" r={7} />
      <Box at={[104, 472, 6, 8]} c="#17241f" r={1} />
      <Box at={[250, 472, 6, 8]} c="#17241f" r={1} />
    </Piece>
    <Piece id="cuisine" at={[312, 338, 218, 152]} wall="#ddf5ea" floor="#c9d5cf" {...props}>
      <Box at={[326, 352, 56, 40]} c="#ffffff" r={4} />
      <Box at={[352, 358, 2, 28]} c="#c9d5cf" r={1} />
      <Box at={[460, 352, 56, 40]} c="#ffffff" r={4} />
      <Box at={[486, 358, 2, 28]} c="#c9d5cf" r={1} />
      <Shape d="M396 338h48v22l14 22h-76l14-22z" c="#c9d5cf" />
      <Shape d="M402 406h36v12a5 5 0 0 1-5 5h-26a5 5 0 0 1-5-5z" c="#f0904a" />
      <Box at={[398, 402, 44, 5]} c="#17241f" r={2} />
      <Box at={[416, 397, 8, 5]} c="#17241f" r={2} />
      <Box at={[384, 423, 72, 5]} c="#17241f" r={2} />
      <Box at={[320, 428, 202, 8]} c="#d9a566" r={3} />
      <Box at={[326, 436, 190, 46]} c="#ffffff" r={4} />
      <Box at={[386, 442, 68, 34]} c="#17241f" r={5} />
      <Box at={[393, 452, 54, 18]} c="#ffd25e" r={3} />
      <Box at={[394, 445, 54, 3]} c="#ffffff" r={1} />
      <Box at={[354, 442, 2, 34]} c="#c9d5cf" r={1} />
      <Box at={[486, 442, 2, 34]} c="#c9d5cf" r={1} />
      <Box at={[334, 406, 10, 18]} c="#34c98b" r={3} />
      <Box at={[348, 410, 10, 14]} c="#ffd25e" r={3} />
      <Box at={[476, 400, 26, 24]} c="#e2eefb" r={4} />
    </Piece>
    <Piece id="entree" at={[542, 338, 144, 152]} wall="#fde9d9" floor="#d9a566" {...props}>
      <Box at={[632, 384, 44, 100]} c="#f0904a" r={5} />
      <Box at={[638, 392, 32, 34]} c="#f8b27f" r={3} />
      <Dot at={[668, 438]} c="#17241f" r={3} />
      <Box at={[560, 372, 56, 70]} c="#ffffff" r={6} />
      <Box at={[566, 380, 7, 18]} c="#0e7a4f" r={1.5} />
      <Box at={[568, 386, 3, 6]} c="#ffffff" r={1} />
      <Box at={[575, 380, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[577, 386, 3, 6]} c="#17241f" r={1} />
      <Box at={[584, 380, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[586, 386, 3, 6]} c="#17241f" r={1} />
      <Box at={[593, 380, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[595, 386, 3, 6]} c="#17241f" r={1} />
      <Box at={[602, 380, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[604, 386, 3, 6]} c="#17241f" r={1} />
      <Box at={[566, 404, 7, 18]} c="#0e7a4f" r={1.5} />
      <Box at={[568, 410, 3, 6]} c="#ffffff" r={1} />
      <Box at={[575, 404, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[577, 410, 3, 6]} c="#17241f" r={1} />
      <Box at={[584, 404, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[586, 410, 3, 6]} c="#17241f" r={1} />
      <Box at={[593, 404, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[595, 410, 3, 6]} c="#17241f" r={1} />
      <Box at={[602, 404, 7, 18]} c="#e2eefb" r={1.5} />
      <Box at={[604, 410, 3, 6]} c="#17241f" r={1} />
      <Box at={[566, 428, 44, 6]} c="#c9d5cf" r={2} />
      {props.shown.includes('allumer') && <>
        <path className={props.project === 'allumer' ? 'ray' : 'ray never'} d="M644 366h20l30 120h-80z" /><Shape d="M642 366a12 12 0 0 1 24 0z" c="#34c98b" /><Box at={[652, 338, 4, 17]} c="#17241f" r={0} />
        <Box at={[618, 448, 10, 16]} c="#ffffff" r={2} /><Dot at={[623, 456]} c="#f0904a" r={2.6} />
      </>}
      <Box at={[554, 470, 70, 12]} c="#a8744a" r={3} />
    </Piece>
  </svg>
)

const state = (id: string, { lit, ready }: Props) => `piece${lit === id ? ' on' : ''}${ready.includes(id) ? ' usable' : ''}`

const Outside = (props: Props) => (
  <g className={state('dehors', props)} onClick={props.ready.includes('dehors') ? () => props.onPick('dehors') : undefined}>
    {[[26, 440], [734, 446]].map(([x, y]) => <g key={x}><path className="stem" d={`M${x} ${y}V504`} /><Dot at={[x!, y!]} c="#34c98b" r={26} /></g>)}
    {props.shown.includes('dehors') && <>
      <path className={props.project === 'dehors' ? 'ray' : 'ray never'} d="M704 330h20l34 172h-54z" />
      <Box at={[698, 306, 14, 6]} c="#c9d5cf" r={2} /><Shape d="M702 330l5-20h14l5 20z" c="#ffd25e" />
    </>}
  </g>
)

/** Combles : la gaine et les boîtes qu'on ne voit plus une fois le mur refermé. */
const Attic = (props: Props) => {
  const clip = useId()
  return (
    <g className={state('combles', props)} onClick={() => props.onPick('combles')}>
      <clipPath id={clip}><path d="M186 162L372 78q8-3 16 0L574 162z" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <Box at={[180, 60, 400, 110]} c="#fde9d9" r={0} />
        {[262, 498].map((x) => <Box key={x} at={[x - 5, 60, 10, 100]} c="#d9a566" r={0} />)}
        <path className="duct" d="M196 146H330q14 0 14-14v-4q0-14 14-14h44q14 0 14 14v4q0 14 14 14H566" />
        <Box at={[362, 98, 36, 32]} c="#ffffff" r={4} /><Box at={[367, 103, 26, 22]} c="#e6e7e9" r={2} />
        {[[300, 146], [460, 146]].map(([x, y]) => <Box key={x} at={[x! - 11, y! - 11, 22, 22]} c="#a9301f" r={5} />)}
        <Box at={[180, 156, 400, 8]} c="#d9a566" r={0} />
      </g>
    </g>
  )
}
