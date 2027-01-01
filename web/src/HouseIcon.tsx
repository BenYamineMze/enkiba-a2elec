// Icônes des projets de la maison : un seul tracé chacune, grille de 24 × 24.
const ICONS: Record<string, string> = {
  bulb: 'M9 17.500h6M10 20.500h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z',
  spots: 'M4 4h16M7 4v3h4V4M13 4v3h4V4M9 10l-3 9M9 10l3 9M15 10l-3 9M15 10l4 9',
  plug: 'M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v4',
  trunk: 'M3 7h18v5H3zM10 12v9h5v-9',
  coil: 'M12 4a8 8 0 1 0 8 8 5.500 5.500 0 1 0-8 5M12 9.500a2.500 2.500 0 1 0 2.500 2.500M20 12v8',
  wifi: 'M3 9.500a13 13 0 0 1 18 0M6.200 13a8.500 8.500 0 0 1 11.600 0M9.300 16.300a4 4 0 0 1 5.400 0M12 19.800v.1',
  pan: 'M4 10h13v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM17 11h4M8 6.500V4M12.500 6.500V4',
  panel: 'M5 3h14v18H5zM8.500 7v4M12 7v4M15.500 7v4M8.500 14.500h7',
  push: 'M5 4h14v16H5zM12 9.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z',
  wall: 'M4 4v16M4 8h6M10 5h7l3 7H7zM10 15l-1 4M14 15v4M18 15l1 4',
  strip: 'M8 9h13v7H8zM12 12.500v.1M16.500 12.500v.1M8 12.500H5a2 2 0 0 1-2-2V7',
  fan: 'M12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM12 10.500C9 7 10 3 13 3s3 4-1 7.500M13.300 12.700c4.500-.800 7.500 2 6 4.600s-5 .7-6-4.600M10.700 12.700c-1.600 4.300-5.500 5.500-7 2.900s2-4.700 7-2.900',
  gate: 'M4 20V6M20 20V6M4 9h16M4 17h16M8.500 9v8M12 9v8M15.500 9v8',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
  tv: 'M3 6h18v11H3zM8.500 20.500h7',
  tool: 'M14.500 6.500a4 4 0 0 1 5-3.500l-2.500 2.500 1.500 1.500L21 4.500a4 4 0 0 1-5.500 5L7 18a2 2 0 0 1-3-3l8.500-8.500',
}

/** Icônes proposées pour un projet créé par la boutique. */
export const OWN_ICONS: Record<string, string> = { tool: 'Outil', fan: 'Ventilateur', gate: 'Portail', sun: 'Solaire', tv: 'Télévision', bulb: 'Ampoule', plug: 'Prise', wifi: 'Internet' }

export const HouseIcon = ({ name, size = 22 }: { name: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d={Object.hasOwn(ICONS, name) ? ICONS[name] : ICONS.tool} />
  </svg>
)
