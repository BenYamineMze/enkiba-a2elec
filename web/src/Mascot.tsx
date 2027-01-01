import { useEffect, useRef } from 'react'
import type { Note } from './note'

type Point = [number, number]

// Repères du dessin (600 × 480) : cases à cocher, et inclinaison du bloc-notes
const LINES = [176, 232, 288, 344]
const BOX = 322
const TILT = (3 * Math.PI) / 180

// Déroulé, en secondes : la main part, puis coche une ligne à la fois
const START = 0.5
const STEP = 1.25
const MOVE = 0.6
const DRAW = 0.34

const SHOULDER: Point = [96, 304]
const REST: Point = [286, 352]
const UPPER = 112
const FORE = 124

/** Point du bloc-notes, une fois celui-ci incliné. */
const onNote = (x: number, y: number): Point => {
  const [dx, dy, c, s] = [x - 430, y - 250, Math.cos(TILT), Math.sin(TILT)]
  return [430 + dx * c - dy * s, 250 + dx * s + dy * c]
}
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t))
/** Début, creux et fin de la coche d'une ligne. */
const tickOf = (row: number): [Point, Point, Point] => {
  const y = LINES[row]!
  return [onNote(BOX - 8, y), onNote(BOX - 2, y + 7), onNote(BOX + 11, y - 9)]
}
const stroke = (a: Point, b: Point) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`

/** Place le personnage à l'instant t. Renvoie vrai quand il n'y a plus rien à animer. */
function pose(svg: SVGSVGElement, t: number): boolean {
  const part = (name: string) => svg.querySelector<SVGGElement>(`.m-${name}`)!
  const rows = svg.querySelectorAll('.m-row')
  const end = START + rows.length * STEP + 0.1
  const over = t > end + 3

  let tip = REST
  rows.forEach((row, i) => {
    const since = t - START - i * STEP
    const drawn = Math.min(1, Math.max(0, (since - MOVE) / DRAW))
    row.querySelector<SVGPathElement>('.m-tick')!.style.strokeDashoffset = String(1 - drawn)
    row.classList.toggle('done', drawn > 0.9)
    if (since < 0) return
    const [from, low, to] = tickOf(i)
    if (since < MOVE) {
      // Un léger arc, la main ne glisse pas sur le papier
      const e = ease(since / MOVE)
      const p = mix(i ? tickOf(i - 1)[2] : REST, from, e)
      tip = [p[0] - 26 * Math.sin(Math.PI * e), p[1] - 10 * Math.sin(Math.PI * e)]
    } else tip = drawn < 0.36 ? mix(from, low, drawn / 0.36) : mix(low, to, (drawn - 0.36) / 0.64)
  })
  if (rows.length && t > end) tip = mix(tickOf(rows.length - 1)[2], REST, ease((t - end) / 0.6))

  const happy = t > end + 0.25
  svg.classList.toggle('sent', happy)
  const hop = t > end ? Math.abs(Math.sin((t - end) * 6)) * 9 * Math.max(0, 1 - (t - end) / 1.4) : 0
  const sway = over ? 0 : Math.sin(t * 2.1) * 1.6 * Math.min(1, end + 3 - t)
  const bob = sway - hop
  part('body').setAttribute('transform', `translate(0 ${bob.toFixed(2)})`)

  // Le regard suit la main, puis revient vers le client
  const x = happy ? 0 : Math.min(3.6, (tip[0] - 173) / 40)
  const y = happy ? 0 : Math.max(-3, Math.min(4, (tip[1] - 150) / 60))
  part('iris').setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`)
  part('head').setAttribute('transform', `rotate(${(happy ? -3 : y * 0.9 + 0.5).toFixed(2)} 173 240)`)
  const blink = !over && (t + 1.6) % 3.1 < 0.13
  part('lids').style.opacity = blink ? '1' : '0'
  part('eyes').style.opacity = blink ? '0' : '1'

  // Bras en deux segments, coude vers le bas
  const wrist: Point = [tip[0] - 58.3, tip[1] + 6]
  const shoulder: Point = [SHOULDER[0], SHOULDER[1] + bob]
  const [dx, dy] = [wrist[0] - shoulder[0], wrist[1] - shoulder[1]]
  const reach = Math.min(UPPER + FORE - 1, Math.hypot(dx, dy))
  const angle = Math.atan2(dy, dx) + Math.acos((UPPER ** 2 + reach ** 2 - FORE ** 2) / (2 * UPPER * reach))
  const elbow: Point = [shoulder[0] + UPPER * Math.cos(angle), shoulder[1] + UPPER * Math.sin(angle)]
  const cuff = mix(elbow, wrist, 0.84)
  part('up').setAttribute('d', stroke(shoulder, elbow))
  part('fore').setAttribute('d', stroke(elbow, mix(elbow, wrist, 0.66)))
  part('cuff').setAttribute('d', stroke(mix(elbow, wrist, 0.74), cuff))
  part('wrist').setAttribute('d', stroke(cuff, wrist))
  part('hand').setAttribute('transform', `translate(${tip[0].toFixed(1)} ${tip[1].toFixed(1)})`)
  return over
}

/** L'électricien qui coche la liste. Il s'anime quand il arrive à l'écran, et recommence si on le touche. */
export function Mascot({ note }: { note: Note }) {
  const ref = useRef<SVGSVGElement>(null)
  const key = JSON.stringify(note)

  useEffect(() => {
    const svg = ref.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { pose(svg, 99); return }
    let frame = 0
    const stop = () => cancelAnimationFrame(frame)
    const play = () => {
      stop()
      let first = 0
      const next = (now: number) => {
        first ||= now
        if (!pose(svg, (now - first) / 1000)) frame = requestAnimationFrame(next)
      }
      frame = requestAnimationFrame(next)
    }
    pose(svg, 0)
    svg.addEventListener('click', play)
    const seen = new IntersectionObserver((all) => (all.at(-1)!.isIntersecting ? play() : stop()), { threshold: 0.35 })
    seen.observe(svg)
    return () => { stop(); seen.disconnect(); svg.removeEventListener('click', play) }
  }, [key])

  return (
    <svg ref={ref} viewBox="0 0 600 480" role="img" aria-label="Un électricien coche une liste d'articles">
      <defs>
        <linearGradient id="mas-s" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8a5536" />
          <stop offset="1" stopColor="#6f4129" />
        </linearGradient>
        <linearGradient id="mas-h" x1="0" y1="0" x2="1" y2="1">
          <stop offset=".35" stopColor="#ffc53d" />
          <stop offset="1" stopColor="#e39f12" />
        </linearGradient>
        <linearGradient id="mas-t" x1="0" y1="0" x2="1" y2=".4">
          <stop offset=".3" stopColor="#f7f9f8" />
          <stop offset="1" stopColor="#d9e3de" />
        </linearGradient>
        <linearGradient id="mas-u" x1="0" y1="0" x2="1" y2="1">
          <stop offset=".2" stopColor="#12603f" />
          <stop offset="1" stopColor="#0b3b27" />
        </linearGradient>
        <linearGradient id="mas-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c98f5a" />
          <stop offset="1" stopColor="#a56d3c" />
        </linearGradient>
        <clipPath id="mas-c">
          <path d="M52 500C50 360 62 276 128 252L150 246H196L220 252C284 274 294 360 292 500Z" />
        </clipPath>
      </defs>
      {/* Fond */}
      <circle cx="300" cy="270" r="222" fill="#c3ecd9" />
      <g className="m-body">
        <path d="M256 292Q288 372 256 398 290 408 340 400" stroke="#d9e3de" strokeWidth="46" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M52 500C50 360 62 276 128 252L150 246H196L220 252C284 274 294 360 292 500Z" fill="url(#mas-t)" />
        <g clipPath="url(#mas-c)">
          <path d="M112 242L134 236 150 344H122ZM234 242L212 236 196 344H224Z" fill="url(#mas-u)" />
          <path d="M104 500V346Q104 332 118 332H228Q242 332 242 346V500Z" fill="url(#mas-u)" />
          <path d="M40 500V424Q90 420 104 396V500ZM300 500V424Q256 420 242 396V500Z" fill="#0b3b27" />
          <path d="M104 404H242" stroke="#ffc53d" strokeWidth="9" opacity=".95" />
        </g>
        <circle cx="136" cy="346" r="7" fill="#ffc53d" />
        <circle cx="210" cy="346" r="7" fill="#ffc53d" />
        <rect x="146" y="352" width="56" height="42" rx="8" fill="#0b3b27" opacity=".55" />
        <g transform="rotate(-6 190 350)">
          <rect x="184" y="322" width="11" height="26" rx="5" fill="#e4483a" />
          <rect x="187.5" y="348" width="4" height="14" fill="#cfd8d4" />
        </g>
        <g className="m-head">
          {/* Cou et tête */}
          <path d="M148 190H198V244Q173 272 148 244Z" fill="#6f4129" />
          <ellipse cx="114" cy="158" rx="11" ry="15" fill="#6f4129" />
          <ellipse cx="232" cy="158" rx="11" ry="15" fill="#6f4129" />
          <path d="M114 122H232L230 166C228 206 202 228 173 228S118 206 116 166Z" fill="url(#mas-s)" />
          <path d="M115.5 158C118 210 144 229 173 229S228 210 230.5 158C222 176 214 181 204 180 190 176 166 176 150 180 136 182 122 174 115.5 158Z" fill="#23130d" />
          <path d="M152 192Q178 182 204 192 200 214 178 214T152 192Z" fill="#6f4129" />
          <path d="M178 158q9 12 1 16-6 2-10-1" stroke="#5b3320" strokeWidth="4" strokeLinecap="round" fill="none" />
          <g className="m-eyes">
            <ellipse cx="152" cy="152" rx="10.5" ry="10.5" fill="#fff" />
            <ellipse cx="202" cy="152" rx="10.5" ry="10.5" fill="#fff" />
            <g className="m-iris">
              <circle cx="152" cy="152" r="6.5" fill="#2a1710" />
              <circle cx="202" cy="152" r="6.5" fill="#2a1710" />
              <circle cx="154.5" cy="149.5" r="2" fill="#fff" />
              <circle cx="204.5" cy="149.5" r="2" fill="#fff" />
            </g>
          </g>
          <g className="m-lids">
            <path d="M141 152q11 7 22 0M191 152q11 7 22 0" stroke="#2a1710" strokeWidth="4" strokeLinecap="round" fill="none" />
          </g>
          <g className="m-brows" stroke="#2a1710" strokeWidth="5.5" strokeLinecap="round" fill="none">
            <path d="M140 133q11-7 22-2M192 131q11-5 22 2" />
          </g>
          <path className="m-smile" d="M158 195q20 15 40 0" stroke="#2a1710" strokeWidth="5" strokeLinecap="round" fill="none" />
          <g className="m-joy">
            <path d="M154 191H202Q200 219 178 219T154 191Z" fill="#5a1620" />
            <path d="M158 191H198V197Q178 202 158 197Z" fill="#fff" />
            <path d="M166 214q12-9 24 0-12 8-24 0Z" fill="#ef7a74" />
          </g>
          {/* Casque */}
          <path d="M102 122C100 40 246 40 244 122Z" fill="url(#mas-h)" />
          <path d="M160 62Q173 56 186 62L190 120H156Z" fill="#e39f12" opacity=".45" />
          <path d="M90 126C88 116 96 113 104 112Q173 94 242 112C250 113 260 116 257 126C256 136 248 136 242 134Q173 116 104 134C97 136 91 136 90 126Z" fill="url(#mas-h)" />
          <path d="M104 131Q173 113 242 131" stroke="#e39f12" strokeWidth="3" fill="none" opacity=".6" />
          <path d="M176 76L164 98H173L169 114 184 92H175Z" fill="#0b3b27" />
          <path d="M120 92Q126 72 144 64" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".55" />
        </g>
        <path d="M144 246Q173 280 202 246" fill="none" stroke="#d9e3de" strokeWidth="7" strokeLinecap="round" />
      </g>
      {/* Bloc-notes */}
      <g transform="rotate(3 430 250)">
        <rect x="284" y="66" width="288" height="372" rx="24" fill="#0b3b27" opacity=".16" transform="translate(-6 14)" />
        <rect x="284" y="62" width="288" height="372" rx="24" fill="url(#mas-b)" />
        <rect x="298" y="84" width="260" height="336" rx="12" fill="#fff" />
        <path d="M390 78V60Q390 50 400 50H412Q414 36 428 36T444 50H456Q466 50 466 60V78Q466 86 458 86H398Q390 86 390 78Z" fill="#8c9a94" />
        <path d="M398 74H458" stroke="#b9c5c0" strokeWidth="5" strokeLinecap="round" />
        <circle cx="428" cy="52" r="5" fill="#5f6d67" />
        <text x="308" y="132" className="m-title">{note.title}</text>
        {note.rows.map((row, i) => (
          <g key={i} className="m-row">
            <rect x={BOX - 14} y={LINES[i]! - 14} width="28" height="28" rx="8" className="m-case" />
            <path className="m-tick" pathLength="1" d={`M${BOX - 8} ${LINES[i]}l6 7 13-16`} />
            <text x={BOX + 26} y={LINES[i]! + 6} className="m-name">{row.name}</text>
            {row.quantity !== null && <text x="544" y={LINES[i]! + 6} textAnchor="end" className="m-count">×&#8201;{row.quantity}</text>}
            {i < note.rows.length - 1 && <path d={`M${BOX - 14} ${LINES[i]! + 28}H546`} stroke="#e8efec" strokeWidth="2" />}
          </g>
        ))}
        <g className="m-sent">
          <rect x="326" y="376" width="222" height="38" rx="19" fill="#34c98b" />
          <path d="M342 395l6 6 11-13M354 400l1 1 11-13" stroke="#0b3b27" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <text x="375" y="401" className="m-ok">{note.end}</text>
        </g>
      </g>
      {/* Main qui tient le bloc-notes */}
      <g transform="rotate(3 290 404)">
        <path d="M262 398Q258 420 276 426L300 424Q312 420 308 410L300 396Q296 388 284 389Z" fill="#8a5536" />
        <path d="M284 393Q304 388 318 394 326 400 318 406 304 410 288 406Z" fill="#8a5536" stroke="#6f4129" strokeWidth="2" />
      </g>
      {/* Bras et crayon, placés par pose() */}
      <g className="m-arm">
        <path className="m-up" stroke="#e9f0ec" strokeWidth="46" strokeLinecap="round" fill="none" />
        <path className="m-fore" stroke="#f7f9f8" strokeWidth="40" strokeLinecap="round" fill="none" />
        <path className="m-cuff" stroke="#c9d6d0" strokeWidth="42" fill="none" />
        <path className="m-wrist" stroke="#8a5536" strokeWidth="25" strokeLinecap="round" fill="none" />
        <g className="m-hand">
          <g transform="rotate(14)">
            <path d="M0 0L-13-5V5Z" fill="#f3d3a2" />
            <path d="M0 0L-5-2V2Z" fill="#23130d" />
            <rect x="-80" y="-5.5" width="67" height="11" fill="#ff8a3c" />
            <rect x="-80" y="-5.5" width="67" height="4" fill="#ffb27d" />
            <rect x="-88" y="-5.5" width="9" height="11" fill="#b9c5c0" />
            <rect x="-97" y="-5.5" width="10" height="11" rx="4" fill="#ef7a74" />
          </g>
          <path d="M-62-16Q-44-28-28-14L-17-5Q-13 3-22 6L-26 16Q-32 30-50 28-68 26-70 8-70-8-62-16Z" fill="#8a5536" />
          <path d="M-20 5Q-32 8-40 2M-26 16Q-38 18-45 12" stroke="#6f4129" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}
