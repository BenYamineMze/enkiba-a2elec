import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const ICONS = ['app/manifest.webmanifest', 'app/icon-180.png', 'app/icon-192.png', 'app/icon-512.png', 'favicon.svg']

/** Écrit app/sw.js : tout ce qu'il faut pour ouvrir l'app de l'équipe sans réseau. */
function serviceWorker(): Plugin {
  return {
    name: 'enkiba-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const hash = createHash('sha256')
        const files = ['/app/']
        const template = readFileSync(at('src/team/sw-template.js'), 'utf8')
        for (const name of Object.keys(bundle).sort()) {
          // Ni les fichiers du site vitrine, ni les alphabets inutiles en français
          if (!name.startsWith('assets/') || /\/site-|-(vietnamese|extra)-/.test(name)) continue
          files.push(`/${name}`)
        }
        const html = bundle['app/index.html']
        if (html?.type !== 'asset') throw new Error('app/index.html absent du build')
        hash.update(html.source).update(files.join()).update(template)
        for (const icon of ICONS) { files.push(`/${icon}`); hash.update(readFileSync(at(`public/${icon}`))) }
        this.emitFile({
          type: 'asset', fileName: 'app/sw.js',
          source: template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)),
        })
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  // jsPDF ne s'en sert que pour convertir du HTML ou du SVG en PDF : inutile ici, et lourd à garder hors ligne
  resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((name) => [name, at('src/team/unused.ts')])) },
  server: { port: 5180 },
  build: { rollupOptions: { input: { site: at('index.html'), app: at('app/index.html') } } },
  test: { environment: 'node' },
})
