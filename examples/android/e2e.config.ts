import { defineConfig } from '@luke-h1/e2e-engine';

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  workers: Number(process.env.E2E_WORKERS ?? 1),
  reporters: [
    'console',
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['html', { outputDir: 'reports/html' }],
  ],
  projects: [
    {
      name: 'android',
      platform: 'android',
      appId: 'dev.lho.checklist',
      app: 'app/build/outputs/apk/debug/app-debug.apk',
      device: { avd: process.env.E2E_AVD ?? 'lho.checklist' },
    },
  ],
});
