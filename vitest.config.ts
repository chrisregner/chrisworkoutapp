import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    cache: false,
    environment: 'jsdom',
    exclude: [...configDefaults.exclude, 'scripts/dev-db-bridge/**', '.worktrees/**'],
    setupFiles: ['./src/ui/testing/setup.ts'],
    testTimeout: 15000,
  },
})
