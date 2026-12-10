import eslint from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['coverage/**', 'dist/**', 'node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['./*', '../*'] }],
    },
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['fastify', 'mongoose', 'mongodb'],
          patterns: [
            './*',
            '../*',
            '#infrastructure/*',
            '#src/*',
            '#server',
            'fastify/*',
            'mongoose/*',
            'mongodb/*',
          ],
        },
      ],
    },
  },
);
