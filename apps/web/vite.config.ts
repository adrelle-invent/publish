import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    strictPort: true,
    proxy: {
      '/api/v1/': process.env.API_TARGET || 'http://127.0.0.1:3001',
      '/api/health/': {
        target: process.env.API_TARGET || 'http://127.0.0.1:3001',
        rewrite: path => path.slice(4),
      },
    },
  },
})
