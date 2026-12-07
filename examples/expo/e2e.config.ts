import { defineConfig } from '@luke-h1/e2e-engine';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporters: [
    'console',
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['html', { outputDir: 'reports/html' }],
  ],
  projects: [
    {
      name: 'ios',
      platform: 'ios',
      appId: 'dev.lho.expochecklist',
      app: 'ios/build/Build/Products/Release-iphonesimulator/Checklist.app',
      device: { simulator: process.env.E2E_SIMULATOR ?? 'lho.expochecklist' },
    },
  ],
});
