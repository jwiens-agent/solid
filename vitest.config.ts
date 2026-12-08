import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { keymapAlias } from './vite.config.ts';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: keymapAlias },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'keymap',
          environment: 'node',
          include: ['packages/keymap/test/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'app',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
        },
      },
    ],
  },
});
