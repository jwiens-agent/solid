import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { keymapAlias } from './vite.config.ts';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: keymapAlias },
  test: {
    projects: [
      'packages/keymap',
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
