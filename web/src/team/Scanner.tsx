import { useEffect, useRef, useState } from 'react'
import type { Product } from './model'
import { findByQr } from './stock'
import { Sheet } from './ui'

const EVERY_MS = 120
/** Côté de l'image analysée : assez fin pour une petite étiquette, assez léger pour un vieux téléphone. */
const SIZE = 640

function cameraMessage(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return "Enkiba n'a pas accès à la caméra. Autorisez-la dans les réglages du téléphone ou du navigateur, puis réessayez."
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Aucune caméra trouvée sur cet appareil.'
  if (name === 'NotReadableError') return 'La caméra est déjà utilisée par une autre app. Fermez-la, puis réessayez.'
  return "La caméra n'a pas pu s'ouvrir. Cherchez l'article par son nom."
}

/** Lit le code QR d'un article avec la caméra. Le lecteur n'est chargé qu'ici, et marche aussi sans réseau. */
export function Scanner({ products, onFound, onClose }: { products: Product[]; onFound: (p: Product) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const [unknown, setUnknown] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // Relus à chaque image : une synchro ne doit pas rouvrir la caméra
  const latest = useRef({ products, onFound, onClose })
  useEffect(() => { latest.current = { products, onFound, onClose } })

  useEffect(() => {
    let open = true
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      open = false
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
    const start = async () => {
      const camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
      stream = camera
      if (!open) { stop(); return } // fermé pendant la demande d'autorisation
      const view = video.current!
      view.srcObject = camera
      const [{ default: read }] = await Promise.all([import('jsqr'), view.play()])
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      const look = () => {
        if (!open) return
        // Le carré central, celui que l'on voit à l'écran
        const side = Math.min(view.videoWidth, view.videoHeight)
        if (side > 0) {
          canvas.width = canvas.height = Math.min(SIZE, side)
          context.drawImage(view, (view.videoWidth - side) / 2, (view.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
          const image = context.getImageData(0, 0, canvas.width, canvas.height)
          const code = read(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data.trim()
          if (code) {
            const product = findByQr(latest.current.products, code)
            if (product) {
              stop()
              navigator.vibrate?.(60)
              latest.current.onFound(product)
              return
            }
            setUnknown(true)
          }
        }
        timer = setTimeout(look, EVERY_MS)
      }
      look()
    }
    setError('')
    setUnknown(false)
    start().catch((e: unknown) => { if (open) { stop(); setError(cameraMessage(e)) } })
    // En arrière-plan, la caméra s'éteint et l'image resterait figée au retour
    const hide = () => { if (document.visibilityState === 'hidden') latest.current.onClose() }
    document.addEventListener('visibilitychange', hide)
    return () => { stop(); document.removeEventListener('visibilitychange', hide) }
  }, [attempt])

  return (
    <Sheet label="Scanner un article" onClose={onClose}>
      {() => <>
        <h1>Scanner un article</h1>
        {error
          ? <><p className="error" role="alert">{error}</p><button className="btn" type="button" onClick={() => setAttempt(attempt + 1)}>Réessayer</button></>
          : <>
            <div className="camera"><video ref={video} muted playsInline aria-label="Image de la caméra" /><i /></div>
            <p className={unknown ? 'error' : undefined} role="status">{unknown ? 'Aucun article ne porte ce code QR.' : "Visez le code QR de l'article."}</p>
          </>}
      </>}
    </Sheet>
  )
}
