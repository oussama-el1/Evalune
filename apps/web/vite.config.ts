/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  optimizeDeps: { include: ['@evalune/contracts'] },
  build: {
    commonjsOptions: {
      include: [/node_modules/, /[\\/]packages[\\/]contracts[\\/]dist[\\/]/],
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.VITE_API_PROXY ?? 'http://localhost:3000',
      '/socket.io': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3000', ws: true },
    },
  },
  // Vitest reuses this file: same plugins and `@/` alias as the app. jsdom is a browser DOM in Node.
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
