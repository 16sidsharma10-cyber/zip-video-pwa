import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico'],
      manifest: {
        name: 'ZIP to Video Pro',
        short_name: 'ZipVideo',
        description: 'Upload ZIP bundles and auto-publish to YouTube',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'favicon.ico', sizes: '64x64', type: 'image/x-icon' }
        ]
      }
    })
  ],
})
