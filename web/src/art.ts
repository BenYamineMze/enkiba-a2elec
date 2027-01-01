import { normalize } from './format'
import { foodArt, goods, wearArt } from './goods'
import type { Trade } from './trades'

// Dessins des articles, faute de photos : grille de 200 × 200, lumière en haut à gauche.
// Les fonctions renvoient du SVG construit ici, jamais à partir d'un texte saisi : le seul
// texte affiché (ampérage) est réduit à des chiffres par artFor.

const R = (x: number, y: number, w: number, h: number, r: number, f: string, o = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${o}/>`
const C = (x: number, y: number, r: number, f: string, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${o}/>`
const P = (d: string, f: string, o = '') => `<path d="${d}" fill="${f}" ${o}/>`
const T = (x: number, y: number, s: number, t: string, f = '#2b2d31') =>
  `<text x="${x}" y="${y}" font-size="${s}" font-weight="700" fill="${f}" text-anchor="middle" font-family="inherit">${t}</text>`
const shade = (w: number, y = 172) => `<ellipse cx="104" cy="${y}" rx="${w}" ry="7" fill="#0b3b2722"/>`

/** Un module de tableau électrique (disjoncteur, différentiel). */
const module = (x: number, w: number, label: string, lever: number, c: string) =>
  R(x,42,w,124,5,'url(#wh)')+P(`M${x+w-7} 42h2a5 5 0 0 1 5 5v114a5 5 0 0 1-5 5h-2z`,'#c5c7ca')
 +R(x+3,70,w-10,68,2,'#e9eaeb')+C(x+w/2-3,55,5,'#9da1a7')+P(`M${x+w/2-7} 55h8`,'none','stroke="#6d7178" stroke-width="1.6"')
 +C(x+w/2-3,153,5,'#9da1a7')+P(`M${x+w/2-7} 153h8`,'none','stroke="#6d7178" stroke-width="1.6"')
 +R(x+w/2-11,lever?88:98,16,24,3,c)+R(x+w/2-11,lever?88:98,16,6,3,'#ffffff55')+T(x+w/2-3,83,8.5,label)+R(x+6,125,w-16,3,1,'#b9bcc0')+R(x+6,131,w-22,3,1,'#c9cbce')

const pots = (n:number)=>shade(30+n*18,152)+Array.from({length:n},(_,i)=>{const x=100-(n-1)*25+i*50;return R(x-23,76,50,62,8,'#a9301f')+R(x-27,72,50,62,8,'#e2513a')+C(x-2,100,19,'#7d2114')+C(x-2,102,15,'#5a160d')+R(x-24,73,44,4,2,'#ff8a72')}).join('')

const draw = {
 dj:(l:string)=>shade(48)+module(80,46,l,1,'#23252a'),
 dd:(l:string)=>shade(76)+module(54,46,l,1,'#34c98b')+R(100,42,54,124,5,'url(#wh)')+P('M147 42h2a5 5 0 0 1 5 5v114a5 5 0 0 1-5 5h-2z','#c5c7ca')+R(104,70,42,68,2,'#e9eaeb')+R(113,78,22,22,3,'#e8b93c')+T(124,93,12,'T')+T(125,116,8.5,'30 mA')+[114,136].map(x=>C(x,55,5,'#9da1a7')+C(x,153,5,'#9da1a7')).join('')+R(108,125,34,3,1,'#b9bcc0'),
 switch:()=>shade(66,176)+R(40,36,126,130,14,'#cfd1d4')+R(36,32,126,130,14,'url(#wh)')+R(58,54,82,86,7,'#dfe0e2')+P('M61 57h76v42l-76 8z','#fff')+P('M61 107l76-8v38H61z','#eceded')+R(94,122,10,4,2,'#34c98b'),
 socket:()=>shade(66,176)+R(40,36,126,130,14,'#cfd1d4')+R(36,32,126,130,14,'url(#wh)')+C(99,97,42,'#d3d5d8')+C(99,99,38,'#e7e8ea')+C(84,99,6,'#26282c')+C(114,99,6,'#26282c')+R(95,69,8,12,3,'#a9adb3'),
 rj:()=>shade(66,176)+R(40,36,126,130,14,'#cfd1d4')+R(36,32,126,130,14,'url(#wh)')+R(66,62,66,70,6,'#dfe0e2')+P('M76 78h46v36h-13v9H89v-9H76z','#26282c')+[82,88,94,100,106,112].map(x=>R(x,79,3,11,1,'#d9a441')).join(''),
 wago:(n:number)=>shade(62,150)+R(42,84,116,58,8,'#d9dcdf')+R(42,84,116,58,8,'none','stroke="#b8bdc2" stroke-width="1.5"')+Array.from({length:n},(_,i)=>{const w=104/n,x=48+i*w;return R(x+1.5,66,w-3,42,3,'#f07f2e')+R(x+1.5,66,w-3,8,3,'#ffa65f')+C(x+w/2,126,Math.min(w/3,6),'#6c7178')}).join(''),
 coil:(c:readonly[string,string])=>shade(68,168)+[0,1,2,3,4].map(i=>`<ellipse cx="100" cy="${132-i*13}" rx="66" ry="27" fill="none" stroke="${c[0]}" stroke-width="13"/><ellipse cx="100" cy="${129.500-i*13}" rx="66" ry="27" fill="none" stroke="${c[1]}" stroke-width="3" opacity=".8"/>`).join('')+P('M158 92q26 10 18 46','none',`stroke="${c[0]}" stroke-width="9" stroke-linecap="round"`)+P('M176 138l-2 12','none','stroke="#c98345" stroke-width="5" stroke-linecap="round"'),
 cable:(n:number)=>shade(72,172)+[0,1,2].map(i=>`<ellipse cx="94" cy="${136-i*21}" rx="66" ry="28" fill="none" stroke="#2a2c31" stroke-width="20"/><ellipse cx="94" cy="${131-i*21}" rx="66" ry="28" fill="none" stroke="#5a5e66" stroke-width="3.500"/>`).join('')+P('M154 90q30 4 24 34','none','stroke="#2a2c31" stroke-width="17"')+['#2f7fe0','#8a4f2a','#58a742','#2a2c31'].slice(0,n).map((c,i)=>P(`M${173+i*5} 122q${i*3-3} 18 ${i*6-9} 34`,'none',`stroke="${c}" stroke-width="4.500" stroke-linecap="round"`)).join(''),
 duct:()=>shade(70,172)+[0,1,2].map(i=>`<ellipse cx="100" cy="${138-i*22}" rx="66" ry="28" fill="none" stroke="#6d7279" stroke-width="21"/><ellipse cx="100" cy="${138-i*22}" rx="66" ry="28" fill="none" stroke="#9ba0a7" stroke-width="21" stroke-dasharray="3 5"/>`).join(''),
 trunk:()=>P('M30 150 150 44l24 14L54 166z','#0b3b2722')+P('M26 138 146 32l26 12L52 152z','#fff')+P('M26 138l26 14v14l-26-14z','#c9cbce')+P('M52 152 172 44v14L52 166z','#dcdee0')+P('M36 134 150 34','none','stroke="#e3e4e6" stroke-width="2"')+P('M30 143l17 9v6l-17-9z','#7d8188'),
 tube:()=>[0,1,2].map(i=>P(`M${36+i*22} ${150+i*4}L${128+i*22} ${38+i*4}`,'none','stroke="#a3a7ad" stroke-width="17"')+P(`M${33+i*22} ${148+i*4}L${125+i*22} ${36+i*4}`,'none','stroke="#d5d7da" stroke-width="6"')+C(36+i*22,150+i*4,8.500,'#74787f')+C(36+i*22,150+i*4,5,'#3b3d42')).join(''),
 panel:(r:number)=>shade(68,182)+R(34,24,132,152,9,'#c9cbce')+R(30,20,132,152,9,'url(#wh)')+Array.from({length:r},(_,i)=>{const h=(120-(r-1)*8)/r,y=36+i*(h+8);return R(42,y,108,h,3,'#3a3d43')+R(42,y+h/2-3,108,6,0,'#a9adb3')+[0,1,2,3,4,5,6].map(k=>R(48+k*15,y+h/2-1,8,2,1,'#6d7178')).join('')}).join(''),
 jbox:()=>shade(66,168)+R(40,46,124,114,10,'#bfc2c6')+R(34,40,124,114,10,'#e6e7e9')+R(44,50,104,94,5,'#f7f7f8')+[[52,58],[140,58],[52,136],[140,136]].map(p=>C(p[0]!,p[1]!,5,'#a3a7ad')).join('')+[72,96,120].map(x=>C(x,154,8,'#8d9198')).join('')+C(34,97,8,'#a3a7ad'),
 // Quatre pots : réduits pour tenir dans le cadre
 pot:(n:number):string=>n>3?`<g transform="translate(20 20) scale(.8)">${pots(n)}</g>`:pots(n),
 bulb:()=>shade(34,180)+P('M100 24c30 0 50 22 50 49 0 22-13 32-19 48H69c-6-16-19-26-19-48 0-27 20-49 50-49z','#ffeaa3')+P('M100 24c30 0 50 22 50 49 0 22-13 32-19 48h-16c18-30 22-76-15-97z','#ffcf4d')+P('M69 121h62l-5 24H74z','#e3e4e6')+P('M112 121h19l-5 24h-16z','#c2c5c9')+[148,156,164].map(y=>R(80,y,40,6,3,'#9da1a7')).join('')+P('M88 170h24l-6 8H94z','#3a3d43')+P('M70 50q8-12 20-15','none','stroke="#fff" stroke-width="6" stroke-linecap="round"'),
 spot:()=>P('M58 116 34 184h132l-24-68z','url(#bm)')+C(100,92,60,'#cfd1d4')+C(98,88,58,'url(#wh)')+C(98,90,42,'#b9bcc1')+C(98,92,38,'#ffe9ae')+C(98,92,24,'#fff7dc')+[0,60,120,180,240,300].map(a=>C(98+31*Math.cos(a*Math.PI/180),92+31*Math.sin(a*Math.PI/180),4,'#ffd05a')).join(''),
 // Article non reconnu : un simple carton, valable pour tout commerce
 box:()=>shade(66,170)+P('M36 76l66-30 62 28v72l-62 28-66-30z','#d9ab72')+P('M36 76l66 28v70l-66-30z','#e9c493')+P('M102 104l62-30v72l-62 28z','#c4935a')+P('M36 76l66-30 62 28-62 30z','#f3d6ad')+P('M66 62l65 29v22l-12 6V97L55 68z','#fff3df'),
  ...goods,
}

export type Kind = keyof typeof draw
export interface Art { kind: Kind; svg: string }
const make = <K extends Kind>(kind: K, ...args: Parameters<(typeof draw)[K]>): Art =>
  ({ kind, svg: (draw[kind] as (...a: unknown[]) => string)(...args) })

const WIRES: [RegExp, readonly [string, string]][] = [
  [/vert|jaune|terre|💚|💛|🟢|🟡/u, ['#3f9a43', '#ecd44a']],
  [/bleu|neutre|🔵|💙/u, ['#2f7fe0', '#9cc6fa']],
  [/rouge|🔴|❤/u, ['#c4372b', '#f0887d']],
  [/marron|brun|🟤|🤎/u, ['#8a5230', '#c99a78']],
  [/orange|🟠|🧡/u, ['#e8842f', '#f9c795']],
  [/violet|🟣|💜/u, ['#7b52b8', '#c3a9e6']],
  [/gris/, ['#868d94', '#c6cbd0']],
  [/blanc|⚪|🤍/u, ['#dfe3e6', '#ffffff']],
]
const BLACK = ['#33363c', '#767b84'] as const

/** Dessin d'après le nom de l'article, puis sa catégorie. L'ordre compte : du plus précis au plus large. */
export function artFor(name: string, category: string, trade: Trade = 'electrical'): Art {
  if (trade !== 'electrical') return goodsArt(normalize(name), trade) ?? goodsArt(normalize(category), trade) ?? make('box')
  // « Appareillage » sert de fourre-tout (cheville, scotch…) : trop vague pour choisir un dessin
  const shelf = normalize(category).replace(/appareillage/, '')
  return match(normalize(name)) ?? match(shelf) ?? make('box')
}

/** Hors électricité, « boîte » ou « plaque » n'ont pas le même sens. Boutique générale : les deux listes. */
function goodsArt(t: string, trade: Trade): Art | null {
  const found = (trade !== 'clothing' && foodArt(t)) || (trade !== 'food' && wearArt(t)) || null
  if (!found) return null
  const [kind, ...args] = found
  return { kind, svg: (goods[kind] as (...a: unknown[]) => string)(...args) }
}

function match(t: string): Art | null {
  const amps = t.match(/(\d{1,3})\s*a\b/)?.[1]
  if (/differentiel|\bddr\b/.test(t)) return make('dd', amps ? `${amps}A` : '')
  if (/disjoncteur|protection/.test(t)) return make('dj', amps ? `C${amps}` : '')
  if (/telerupteur|contacteur|minuterie|parafoudre/.test(t)) return make('dj', '')
  if (/wago|domino|borne/.test(t)) return make('wago', Math.min(8, Math.max(2, Number(t.match(/\d+/)?.[0] ?? 3))))
  if (/rj\s*45|reseau|ethernet/.test(t)) return make('rj')
  if (/pot rouge|pots? d'?encastrement/.test(t)) return make('pot', /quadr/.test(t) ? 4 : /tripl/.test(t) ? 3 : /doubl/.test(t) ? 2 : 1)
  if (/inter+upteur|va.et.vient|poussoir|variateur|plaque|appareillage/.test(t)) return make('switch')
  if (/\bprises?\b/.test(t)) return make('socket')
  if (/coffret|tableau/.test(t)) return make('panel', Number(t.match(/([1-3])\s*r/)?.[1] ?? 1))
  if (/boite|boitier|derivation/.test(t)) return make('jbox')
  if (/\bspots?\b|projecteur/.test(t)) return make('spot')
  if (/ampoule|douille|eclairage|lampe|hublot|reglette|\bled\b/.test(t)) return make('bulb')
  if (/gaine|\bicta\b/.test(t)) return make('duct')
  if (/moulure|goulotte|angle|embout/.test(t)) return make('trunk')
  if (/\btubes?\b/.test(t)) return make('tube')
  if (/\bcabl/.test(t)) return make('cable', Math.min(4, Math.max(2, Number(t.match(/(\d)\s*[gx]\s*\d/)?.[1] ?? 3))))
  if (/\bfils?\b/.test(t)) return make('coil', WIRES.find(([re]) => re.test(t))?.[1] ?? BLACK)
  return null
}
