import { defineConfig, devices } from '@playwright/test';

// Dùng Chrome đã cài trên Windows, tránh cần tải thêm trình duyệt.
// Trên hệ điều hành khác: npx playwright install chromium.
export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: '**/fullstack.spec.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    ...devices['Desktop Chrome'],
    launchOptions: process.platform === 'win32' ? { channel: 'chrome' } : {},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
    env: { VITE_USE_API: 'false' },
  },
});
