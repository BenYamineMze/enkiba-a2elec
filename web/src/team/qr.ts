import qrcode from 'qrcode-generator'

/** Cases noires d'un code QR, réunies en bandes horizontales. `size` : côté en cases, sans marge. */
export function qrBars(code: string): { size: number; bars: { x: number; y: number; w: number }[] } {
  const qr = qrcode(0, 'M')
  qr.addData(code)
  qr.make()
  const size = qr.getModuleCount()
  const bars: { x: number; y: number; w: number }[] = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!qr.isDark(y, x)) continue
      const start = x
      while (x + 1 < size && qr.isDark(y, x + 1)) x++
      bars.push({ x: start, y, w: x - start + 1 })
    }
  }
  return { size, bars }
}

/** Le même, en tracé SVG. */
export const qrPath = (code: string) => {
  const { size, bars } = qrBars(code)
  return { size, d: bars.map((b) => `M${b.x} ${b.y}h${b.w}v1h-${b.w}z`).join('') }
}
