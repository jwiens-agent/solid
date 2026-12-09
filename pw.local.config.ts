import { defineConfig } from '@playwright/test';
import base from './playwright.config';
const PORT = 4391;
export default defineConfig({
  ...base,
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
