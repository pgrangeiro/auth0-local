import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['development', 'node'] },
  test: {
    exclude: [...configDefaults.exclude, '**/*.compose.test.ts'],
  },
});
