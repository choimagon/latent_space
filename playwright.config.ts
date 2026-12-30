import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 20_000,
  workers: 3,
  use: {
    baseURL: 'http://127.0.0.1:4275/latent_space/',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: {width: 1280, height: 880},
    actionTimeout: 5000,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4275 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4275/latent_space/',
    timeout: 15_000,
  },
})
