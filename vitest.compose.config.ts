import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['development', 'node'] },
  test: {
    include: ['tests/integration/**/*.compose.test.ts'],
    hookTimeout: 300000,
    testTimeout: 300000,
    fileParallelism: false,
  },
});
