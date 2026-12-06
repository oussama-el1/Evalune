/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  // Contracts are a linked CommonJS build whose exports change without a lockfile change.
  // Rebuild the optimized bundle on startup after dev:web builds contracts.
  optimizeDeps: { include: ['@evalune/contracts'], force: true },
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
