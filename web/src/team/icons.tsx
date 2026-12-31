import type { ReactNode } from 'react'

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const f = { fill: 'currentColor', stroke: 'currentColor', strokeWidth: 0.8, strokeLinejoin: 'round' } as const

/** Mêmes idées que dans l'app Android : maison, carton, ticket, graphique, caddie, caisse, portefeuille. */
const ICONS = {
  home: <path {...s} d="M4 10.8 12 4l8 6.800V19a1 1 0 0 1-1 1h-4.500v-5.500h-5V20H5a1 1 0 0 1-1-1z" />,
  homeFull: <path {...f} d="M4 10.8 12 4l8 6.800V19a1 1 0 0 1-1 1h-4.500v-5.500h-5V20H5a1 1 0 0 1-1-1z" />,
  box: <path {...s} d="M12 2.800 20.200 7.400v9.200L12 21.200l-8.200-4.600V7.400zM3.800 7.400 12 12l8.200-4.600M12 12v9.200" />,
  boxFull: <path {...f} d="M12 2l8.600 4.800-8.600 4.800-8.600-4.800zM2.800 8.500l8.300 4.700V22l-8.300-4.700zM21.200 8.500l-8.300 4.700V22l8.300-4.700z" />,
  boxAlert: <><path {...f} d="M12 2l8.600 4.800-8.600 4.800-8.600-4.800zM2.800 8.500l8.300 4.700V22l-8.300-4.700z" /><path {...s} strokeWidth={2.7} d="M17.200 12.600v4.800M17.200 21.200v.1" /></>,
  receipt: <path {...s} d="M6 3h12v18l-2.400-1.600L13.200 21 12 20l-1.200 1-2.400-1.600L6 21zM9.500 8h5M9.500 12h5" />,
  receiptFull: <><path {...f} d="M6 3h12v18l-2.400-1.600L13.200 21 12 20l-1.200 1-2.400-1.600L6 21z" /><path {...s} stroke="var(--pill)" d="M9.500 8h5M9.500 12h5" /></>,
  chart: <path {...s} d="M4 4h16v16H4zM8.500 16v-4M12 16V8M15.500 16v-2.500" />,
  chartFull: <><path {...f} d="M4 4h16v16H4z" /><path {...s} stroke="var(--pill)" d="M8.500 16v-4M12 16V8M15.500 16v-2.500" /></>,
  cart: <><path {...s} d="M2.500 3.500h2.300l2.600 11h10l2-6.500" /><path {...s} d="M13 3v6M10 6h6" /><circle {...f} cx="8.800" cy="19" r="1.500" /><circle {...f} cx="16.300" cy="19" r="1.500" /></>,
  till: <><path {...f} d="M4 14h16v6H4z" /><path {...s} d="M6 14V9h12v5M9 9V4.500h6V9" /><path {...s} stroke="var(--on)" d="M10 17h4" /></>,
  quote: <><path {...f} d="M6 3h8l4 4v14H6z" /><path {...s} strokeWidth={1.800} stroke="var(--on)" d="M9 11h6M9 14.500h6M9 18h3" /></>,
  wallet: <><path {...f} d="M4 6.500h14.500V19H4z" /><path {...s} d="M4 6.500 15.500 3.500v3" /><path {...f} stroke="var(--on)" strokeWidth={1.500} d="M13.500 10.500H21v4.500h-7.500z" /></>,
  cash: <><path {...f} d="M3 7h18v10H3z" /><circle cx="12" cy="12" r="2.600" fill="var(--on)" /></>,
  bank: <path {...f} d="M12 3.500 21 8.500H3zM5 10.500h2.500V17H5zM10.800 10.500h2.500V17h-2.500zM16.500 10.500H19V17h-2.500zM3.500 18.500h17v2h-17z" />,
  sync: <path {...s} d="M19.500 9.500A8 8 0 0 0 5.300 7.700L4 9.200M4 4.500v4.700h4.700M4.500 14.500a8 8 0 0 0 14.200 1.800l1.300-1.500M20 19.500v-4.700h-4.700" />,
  contrast: <><circle {...s} cx="12" cy="12" r="8.500" /><path fill="currentColor" d="M12 3.500a8.500 8.500 0 0 1 0 17z" /></>,
  swap: <path {...s} d="M4 8.500h15M15.500 5 19 8.500 15.500 12M20 15.500H5M8.500 12 5 15.500 8.500 19" />,
  phone: <><path {...s} d="M7 2.800h10v18.400H7z" /><path {...s} d="M12 7v6.500M9.500 11 12 13.500 14.500 11" /></>,
  logout: <path {...s} d="M10 4H5v16h5M14.500 8l4 4-4 4M18 12H9.500" />,
  chevron: <path {...s} d="m9.500 6 6 6-6 6" />,
  back: <path {...s} d="m14.500 6-6 6 6 6" />,
  search: <path {...s} d="M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500 20 20" />,
  plus: <path {...s} d="M12 5.500v13M5.500 12h13" />,
  minus: <path {...s} d="M5.500 12h13" />,
  trash: <path {...s} d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10.500 11v5M13.500 11v5" />,
  chat: <><path {...f} d="M3 4h13v9.500H8L4.500 16.500v-3H3z" /><path {...s} d="M19 8.500h2v9h-1.500v3L16 17.500H9.500" /></>,
  send: <path {...f} d="M3.500 4 21 12 3.500 20l1.800-6.500L14 12 5.300 10.500z" />,
  clock: <><circle {...s} cx="12" cy="12" r="8.500" /><path {...s} d="M12 7v5l3.500 2" /></>,
  store: <path {...f} d="M4 4h16l1 5.500a2.500 2.500 0 0 1-4.500 1.300 2.800 2.800 0 0 1-4.500 0 2.800 2.800 0 0 1-4.500 0A2.500 2.500 0 0 1 3 9.500zM5 13.500h14V20H5z" />,
  close: <path {...s} d="m6 6 12 12M18 6 6 18" />,
  person: <><circle {...f} cx="12" cy="8" r="4" /><path {...f} d="M4.500 20.500c0-4 3.300-6.500 7.500-6.500s7.500 2.500 7.500 6.500z" /></>,
  people: <><circle {...f} cx="9" cy="8.500" r="3.500" /><path {...f} d="M2.500 19.500c0-3.500 2.900-5.500 6.500-5.500s6.500 2 6.500 5.500z" /><path {...s} d="M15.500 5.500a3 3 0 0 1 0 6M18 14.500c2.200.7 3.500 2.300 3.500 4.500" /></>,
  lock: <><path {...f} d="M5 10.500h14V20.500H5z" /><path {...s} d="M8 10.500V7.500a4 4 0 0 1 8 0v3" /></>,
  key: <><circle {...s} cx="8" cy="12" r="4" /><path {...s} d="M12 12h9M18 12v3.500" /></>,
  city: <path {...f} fillRule="evenodd" d="M3.500 9.500h7V4h10v16.500h-17zM6 12.500v1.500h2v-1.500zM6 16v1.500h2V16zM13 7v1.500h1.500V7zM16.500 7v1.500H18V7zM13 11v1.500h1.500V11zM16.500 11v1.500H18V11zM13 15v1.500h1.500V15zM16.500 15v1.500H18V15z" />,
  globe: <><circle {...s} cx="12" cy="12" r="8.500" /><path {...s} d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17" /></>,
  scan: <path {...s} d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h3v3H8zM13.500 8H16v3M8 13.500V16h3M13.500 13.500H16V16h-2.500z" />,
  qr: <><path {...s} d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" /><path {...f} d="M14 14h2.500v2.500H14zM17.500 17.500H20V20h-2.500zM17.500 14H20v1.500h-2.500zM14 18.500h1.500V20H14z" /></>,
  checklist: <path {...s} d="m3.500 7 2 2 3.500-4M3.500 16l2 2 3.500-4M12.500 7.500H20.500M12.500 16.500H20.500" />,
  camera: <><path {...s} d="M3.500 7.500h4L9 5h6l1.500 2.500h4v12h-17z" /><circle {...s} cx="12" cy="13" r="3.500" /></>,
  share: <path {...s} d="M12 14V3.500M8.500 6.500 12 3l3.500 3.500M7.500 10H5.500v11h13V10h-2" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{ICONS[name]}</svg>
)
