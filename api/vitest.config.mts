import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // config/env.ts exige a variável; teste unitário não abre conexão.
    env: { DATABASE_URL: 'postgresql://teste-unitario' },
  },
})
