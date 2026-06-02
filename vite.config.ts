import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { devInstanceConfig } from './scripts/dev-db-bridge/config.mjs'

export default defineConfig({
  plugins: [react()],
  cacheDir: '.vite',
  define: {
    'import.meta.env.DEV_DB_BRIDGE_PORT': JSON.stringify(devInstanceConfig.bridgePort),
  },
  optimizeDeps: {
    exclude: ['@electric-sql/pglite'],
  },
  server: {
    host: '0.0.0.0',
    port: devInstanceConfig.appPort,
    watch: { usePolling: true },
  },
})
