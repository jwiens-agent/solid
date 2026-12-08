import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export const keymapAlias = {
  '@solid/keymap': fileURLToPath(new URL('./packages/keymap/src/index.ts', import.meta.url)),
};

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1000 }, // three.js alone is ~700 kB
  resolve: { alias: keymapAlias },
});
