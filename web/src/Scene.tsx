import { raw } from './goods'
import type { Trade } from './trades'

const at = (svg: string, x: number, y: number, w: number, [vw, vh]: [number, number] = [120, 120]) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${(w * vh) / vw}" viewBox="0 0 ${vw} ${vh}">${svg}</svg>`

/** Étal sous son auvent ; sans épicerie, des cartons : valable pour tout commerce. */
function stall(food: boolean): string {
  const [stripe, back, shelf, edge] = food ? ['#d7263d', '#f3a712', '#b5651d', '#d98b3a'] : ['#1c9a66', '#ddf5ea', '#8a5d37', '#b98a55']
  const cartons = [[6, 46, 104], [96, 52, 98], [196, 46, 104], [288, 50, 98]].map(([x, y, w]) => at(raw.carton(), x!, y!, w!)).join('')
  const front = food
    ? at(raw.sack('#2a7f9e', 'SUCRE'), -8, 100, 136) + at(raw.sack('#c4232f', 'RIZ'), 90, 92, 146) + at(raw.jug(), 206, 118, 104) + at(raw.can('#c4232f', false), 270, 136, 82) + at(raw.can('#2f6db5', true), 320, 132, 84)
    : at(raw.carton(), 30, 104, 126) + at(raw.carton(), 148, 120, 104) + at(raw.carton(), 246, 100, 130)
  return `<path d="M0 20H390V230H0z" fill="${back}"/><path d="M0 176H390V230H0z" fill="${shelf}"/><path d="M0 176H390V184H0z" fill="${edge}"/>`
    + Array.from({ length: 10 }, (_, i) => `<path d="M${i * 39} 10h39v42a19.500 15 0 0 1-39 0z" fill="${i % 2 ? '#fff' : stripe}"/>`).join('')
    + '<path d="M0 0H390V12H0z" fill="#14342b"/>' + cartons + front
}

const dummy = (svg: string, x: number, y: number, w: number) =>
  at('<path d="M60 2q8 0 7 9l1 9H52l1-9Q52 2 60 2z" fill="#d8b08c"/><path d="M60 140v46" stroke="#c9a06c" stroke-width="4"/><ellipse cx="60" cy="188" rx="26" ry="5" fill="#c9a06c"/>' + svg, x, y, w, [120, 194])

/** Vitrine éclairée, le soir. */
const shopWindow = () =>
  '<path d="M0 0h390v300H0z" fill="#8c3a5b"/><path d="M14 224H376V270H14z" fill="#5a2540"/>'
  + [80, 195, 310].map((x) => `<path d="M${x} 14v20" stroke="#2a0c22" stroke-width="3"/><path d="M${x - 15} 46q3-13 15-13t15 13z" fill="#f3cf72"/><circle cx="${x}" cy="120" r="105" fill="url(#glow)"/>`).join('')
  + dummy(raw.boubou('#f2ece4', ''), 20, 62, 118) + dummy(raw.dress('#d8334a', 'flowers'), 133, 50, 128) + dummy(raw.salouva('#1c8a8f', ''), 254, 62, 118)
  + '<path d="M14 14h60L14 150z" fill="#fff" opacity=".09"/><path d="M0 0h390v300H0zM14 14v256h362V14z" fill="#2a0c22" fill-rule="evenodd"/><path d="M0 270h390v30H0z" fill="#21091a"/>'

/** Devanture dessinée de l'accueil, selon le métier. */
export function Scene({ trade }: { trade: Exclude<Trade, 'electrical'> }) {
  const wear = trade === 'clothing'
  return <svg viewBox={wear ? '0 0 390 300' : '0 0 390 230'} aria-hidden="true" dangerouslySetInnerHTML={{ __html: wear ? shopWindow() : stall(trade === 'food') }} />
}
