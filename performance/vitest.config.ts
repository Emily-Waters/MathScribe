// The benchmark's own config, so `npm test` never runs it: `npm run perf` (see bench.check.ts).
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['performance/*.check.ts'],
    environment: 'node',
    // (The modules registered first, as the app's entry does.)
    setupFiles: ['src/test/setup.ts'],
    // (Timings are steadier with nothing else running.)
    fileParallelism: false,
    testTimeout: 1_800_000,
  },
})
