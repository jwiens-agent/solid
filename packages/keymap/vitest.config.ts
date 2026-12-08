import { defineConfig } from 'vitest/config';

// Self-contained: no React plugin and no app alias, so the package tests run on their own.
export default defineConfig({
  test: {
    name: 'keymap',
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
