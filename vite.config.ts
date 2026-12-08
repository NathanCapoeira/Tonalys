import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { rolldownOptions: { output: { codeSplitting: {
    groups: [{ name: 'audio-vendor', test: /node_modules[\\/](tone|standardized-audio-context)[\\/]/ }],
  } } } },
  plugins: [react(), tailwind(), VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: 'Tonalys — Laboratório de percepção', short_name: 'Tonalys', lang: 'pt-BR',
      description: 'Ouça. Compreenda. Crie.', theme_color: '#0B0E17',
      background_color: '#0B0E17', display: 'standalone',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{html,js,css,png,woff,woff2,mp3,txt,webmanifest}'],
      cleanupOutdatedCaches: true,
    },
  })],
})
