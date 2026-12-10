---
applyTo: 'src/**/*, tests/**/*, package.json, tsconfig*.json, vitest.config.ts'
---

# Imports and TypeScript

- Use absolute package imports: `#domain/*`, `#infrastructure/*`, and `#server`. Never use relative project-module imports or an unused `#application/*` alias.
- Configure aliases in `package.json` and update dependent scripts/tests together with source moves; do not rely on TypeScript-only aliases.
- Keep aliases aligned between Node package imports, TypeScript, Vitest, and scripts. Resolve source `.ts` files with the `development` condition and compiled `.js` files by default; do not rely on TypeScript-only aliases.
- Run source entry points with `--conditions=development` (included in `pnpm dev`); compiled local execution runs without this condition. Both modes are for local development only. Keep third-party and `node:` imports unchanged.
