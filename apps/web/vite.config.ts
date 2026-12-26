import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Read the web project's public Firebase settings only. Avoid exposing a
// similarly named API_KEY from a developer's shell or the CI environment.
const web =
  process.env.WEB_FIREBASE_ENV === 'compose'
    ? process.env
    : existsSync('.env')
      ? parseEnv(readFileSync('.env', 'utf8'))
      : {}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.FIREBASE_WEB_CONFIG': JSON.stringify({
      apiKey: web.API_KEY,
      authDomain: web.AUTH_DOMAIN,
      projectId: web.PROJECT_ID,
      storageBucket: web.STORAGE_BUCKET,
      messagingSenderId: web.MESSAGING_SENDER_ID,
      appId: web.APPID,
    }),
  },
  server: {
    strictPort: true,
    proxy: {
      '/api/v1/': process.env.API_TARGET || 'http://127.0.0.1:3001',
      '/api/health/': {
        target: process.env.API_TARGET || 'http://127.0.0.1:3001',
        rewrite: (path) => path.slice(4),
      },
    },
  },
})
