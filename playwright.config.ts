import { defineConfig } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { isolatedDatabaseUrl } from './tests/support/database'

const databaseUrl = isolatedDatabaseUrl()
const port = Number(process.env.PLAYWRIGHT_PORT ?? '3199')
const baseURL = `http://127.0.0.1:${port}`
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  workers: 1,
  timeout: 75_000,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: executablePath ? { executablePath } : {},
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run db:migrate && npm run start',
    url: `${baseURL}/api/v1/health`,
    timeout: 30_000,
    reuseExistingServer: false,
    env: {
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(port),
      APP_ORIGIN: baseURL,
      DATABASE_URL: databaseUrl,
      SESSION_SECRET: randomBytes(32).toString('hex'),
      COOKIE_SECURE: 'false',
      STATIC_DIR: fileURLToPath(new URL('./apps/web/dist', import.meta.url)),
      LOG_LEVEL: 'error',
    },
  },
})
