import { defineConfig, devices } from '@playwright/test';

/**
 * E2E contra um servidor já rodando (BASE_URL). Não sobe webServer: na CI o job
 * levanta web + API + Worker antes; no smoke, BASE_URL aponta para produção.
 *
 * Tempos generosos: no plano gratuito a API e o Worker podem levar até ~1 min para acordar.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    locale: 'pt-BR',
    navigationTimeout: 60_000,
    actionTimeout: 20_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      // Celular: só as páginas públicas marcadas para o smoke de produção.
      name: 'mobile',
      testMatch: /publico\.spec\.ts/,
      grep: /@producao/,
      use: { ...devices['Pixel 7'] },
    },
  ],
});
