import { UserError } from './rules'

// Photo d'un article, réduite sur l'appareil avant l'envoi : carrée, sans les données de
// l'appareil photo (lieu, date), et assez légère pour des centaines d'articles.

/** Poids visé ; le serveur refuse au-delà de 40 Ko (migration product_photos). */
export const TARGET = 30 * 1024
const LIMIT = 40 * 1024
const UNREADABLE = "Cette photo n'a pas pu être lue. Choisissez une image JPEG ou PNG."

/** Du plus beau au plus léger : la qualité baisse d'abord, puis la taille. */
export const STEPS = [[480, 0.75], [480, 0.62], [480, 0.5], [480, 0.4], [400, 0.45], [320, 0.45], [320, 0.3]] as const

/** Premier essai sous le poids visé, sinon le plus léger. `encode` rend null si le format est inconnu. */
export async function lightest<T extends { size: number }>(encode: (size: number, quality: number) => Promise<T | null>, target = TARGET): Promise<T | null> {
  let best: T | null = null
  for (const [size, quality] of STEPS) {
    const file = await encode(size, quality)
    if (!file) return null
    if (!best || file.size < best.size) best = file
    if (file.size <= target) return file
  }
  return best
}

export async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new UserError(UNREADABLE) })
  try {
    // Carré pris au centre
    const side = Math.min(bitmap.width, bitmap.height)
    const canvases = new Map<number, HTMLCanvasElement>()
    const draw = (size: number) => {
      const done = canvases.get(size)
      if (done) return done
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const pen = canvas.getContext('2d')
      if (!pen) throw new UserError(UNREADABLE)
      pen.fillStyle = '#fff' // un fond transparent deviendrait noir en JPEG
      pen.fillRect(0, 0, size, size)
      pen.imageSmoothingQuality = 'high'
      pen.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
      canvases.set(size, canvas)
      return canvas
    }
    const encode = (type: string) => (size: number, quality: number) =>
      new Promise<Blob | null>((done) => draw(size).toBlob((b) => done(b?.type === type ? b : null), type, quality))
    // Safari (iPhone) ne sait pas écrire le WebP et rendrait un PNG : JPEG dans ce cas
    const out = await lightest(encode('image/webp')) ?? await lightest(encode('image/jpeg'))
    if (!out) throw new UserError(UNREADABLE)
    if (out.size > LIMIT) throw new UserError("Cette photo reste trop lourde. Prenez l'article sur un fond simple.")
    return out
  } finally { bitmap.close() }
}

/** Aperçu avant l'envoi. */
export const dataUrl = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader()
  reader.onload = () => done(reader.result as string)
  reader.onerror = () => fail(new UserError(UNREADABLE))
  reader.readAsDataURL(blob)
})
