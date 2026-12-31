/** Apparence choisie sur cet appareil, comme dans l'app Android. */
export const THEMES = { system: 'Système', light: 'Clair', dark: 'Sombre' } as const
export type Theme = keyof typeof THEMES
const KEY = 'enkiba.theme'
const dark = () => matchMedia('(prefers-color-scheme: dark)')

export function getTheme(): Theme {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

export function applyTheme() {
  const theme = getTheme()
  const isDark = theme === 'dark' || (theme === 'system' && dark().matches)
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', isDark ? '#0f1714' : '#f4f8f6')
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme)
  applyTheme()
}

export function watchTheme() {
  applyTheme()
  dark().addEventListener('change', applyTheme)
}
