import { useEffect, useState } from 'react'

interface InstallEvent extends Event { prompt(): Promise<void> }
let installEvent: InstallEvent | null = null
const watchers = new Set<() => void>()
const notify = () => watchers.forEach((w) => w())
let waiting: ServiceWorker | null = null

/** À appeler une fois, au démarrage. */
export function startPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installEvent = e as InstallEvent
    notify()
  })
  window.addEventListener('appinstalled', () => { installEvent = null; notify() })
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) location.reload() })
  void navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).then((reg) => {
    const check = () => {
      // Une version attend : on propose, on n'impose pas (une vente peut être en cours)
      if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; notify() }
    }
    check()
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', check))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void reg.update().catch(() => undefined)
    })
  }).catch(() => undefined)
}

const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
// L'iPad se présente comme un Mac, mais avec un écran tactile
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export interface Pwa {
  /** « prompt » : bouton du navigateur ; « ios » : à faire à la main ; null : installée ou impossible ici. */
  install: 'prompt' | 'ios' | null
  runInstall: () => void
  updateReady: boolean
  applyUpdate: () => void
}

export function usePwa(): Pwa {
  const [, render] = useState(0)
  useEffect(() => {
    const w = () => render((n) => n + 1)
    watchers.add(w)
    return () => { watchers.delete(w) }
  }, [])
  return {
    install: isInstalled() ? null : installEvent ? 'prompt' : isApple() ? 'ios' : null,
    runInstall: () => { void installEvent?.prompt(); installEvent = null; notify() },
    updateReady: waiting !== null,
    applyUpdate: () => waiting?.postMessage('update'),
  }
}
