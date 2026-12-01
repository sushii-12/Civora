import { defineConfig } from '@playwright/test'

const browserName = process.env.CIVORA_TEST_BROWSER === 'firefox' ? 'firefox' : 'chromium'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.ts',
  workers: 1,
  timeout: 90_000,
  use: {
    browserName,
    serviceWorkers: 'block',
    baseURL: process.env.CIVORA_WEB_URL || 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
  },
})
