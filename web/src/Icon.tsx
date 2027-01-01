const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const ICONS = {
  search: <g {...stroke}><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></g>,
  bag: <path {...stroke} strokeWidth={2} d="M5 8h14l-1.2 11.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8zM8.500 8V6.500a3.500 3.500 0 0 1 7 0V8" />,
  plus: <path {...stroke} strokeWidth={2.8} d="M12 5v14M5 12h14" />,
  minus: <path {...stroke} strokeWidth={2.8} d="M5 12h14" />,
  horn: <path {...stroke} strokeWidth={2} d="M4 10v4h3l8 4V6l-8 4zM18.500 9.500a4 4 0 0 1 0 5" />,
  close: <path {...stroke} strokeWidth={2.4} d="m5 5 14 14M19 5 5 19" />,
  arrow: <path {...stroke} strokeWidth={2.5} d="M4 12h15M13 6l6 6-6 6" />,
  home: <path fill="currentColor" d="M12 3.500 3.500 11v8.500A1.500 1.500 0 0 0 5 21h4.500v-6h5v6H19a1.500 1.500 0 0 0 1.500-1.500V11z" />,
  tiles: <g fill="currentColor">{[[3.5, 3.5], [13, 3.5], [3.5, 13], [13, 13]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="7.5" height="7.5" rx="2.2" />)}</g>,
  box: <path fill="currentColor" d="M4 4.500h16a1 1 0 0 1 1 1V9H3V5.500a1 1 0 0 1 1-1zM4 10.500h16V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm5 2.500v2h6v-2z" />,
  pin: <path fill="currentColor" fillRule="evenodd" d="M12 21.500s7.500-6.500 7.500-12a7.500 7.500 0 0 0-15 0c0 5.500 7.500 12 7.500 12zM12 12.300a2.800 2.800 0 1 1 0-5.600 2.800 2.800 0 0 1 0 5.600z" />,
  whatsapp: <><path {...stroke} strokeWidth={2} d="M12 3a9 9 0 0 0-7.700 13.600L3 21l4.500-1.200A9 9 0 1 0 12 3z" /><path fill="currentColor" d="M9.300 7.800c.3 0 .5.100.6.400l.7 1.600c.1.200 0 .4-.1.600l-.6.700c.6 1.200 1.500 2 2.700 2.600l.8-.9c.2-.2.4-.2.6-.1l1.500.8c.3.100.4.300.4.500 0 1.100-1 2-2 2-3 0-6.200-3.200-6.200-6.200 0-1.100.7-2 1.600-2z" /></>,
}

export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">{ICONS[name]}</svg>
)
