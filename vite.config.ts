import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

// Numéro de version affiché dans le site (lu dans package.json, à mettre à jour avec CHANGELOG.md).
// Une beta (6.0.0-beta.1) n'est ni affichée ni annoncée : le site montre la dernière version du CHANGELOG.md.
const { version: packageVersion } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
const released = /^## (\d+\.\d+\.\d+)/m.exec(readFileSync(new URL('./CHANGELOG.md', import.meta.url), 'utf8'))?.[1]
const version = packageVersion.includes('-') && released ? released : packageVersion

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Version écrite dans index.html : le serveur la compare à celle des onglets ouverts
    { name: 'jokr-version', transformIndexHtml: { order: 'pre', handler: html => html.replace('%APP_VERSION%', version) } },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
})
