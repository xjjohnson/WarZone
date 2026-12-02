import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { files: ['apps/web/public/sw.js'], languageOptions: { globals: { self: 'readonly', caches: 'readonly', URL: 'readonly', fetch: 'readonly', location: 'readonly', Response: 'readonly' } } },
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: { URL: 'readonly', console: 'readonly' } } },
  { ignores: ['**/dist/**', '**/node_modules/**', '.tsbuild/**', 'site/**', 'apps/android/**', 'classic/**', 'tools/playtest/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // The simulation must stay deterministic and host-independent.
    files: ['packages/sim/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'process', 'require', 'localStorage'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Use the seeded Rng.' }, { object: 'Date', property: 'now', message: 'Sim time comes from ticks.' }],
    },
  },
);
