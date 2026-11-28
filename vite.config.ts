import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// base './' so the built site works from any folder, e.g. GitHub Pages at
// https://<user>.github.io/foxtracker/. `npm run build` writes to docs/, which
// Pages serves from the main branch (no Actions minutes needed).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'docs', emptyOutDir: true },
  test: { include: ['tests/**/*.test.ts'] },
});
