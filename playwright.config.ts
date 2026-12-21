import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Node builds some fixtures (visit dates); give it the same zone as the browser.
process.env.TZ = 'Asia/Kolkata';

// The dev server reads .env; the specs must see the same values. The owner AI tools flag changes the tools list, and
// the two 360 Tours store URLs add store badges next to "Create 360 tour".
for (const name of ['PUBLIC_AI_OWNER_TOOLS', 'PUBLIC_TOURS_APP_STORE_URL', 'PUBLIC_TOURS_PLAY_STORE_URL']) {
  if (process.env[name] !== undefined) continue;
  try {
    const m = new RegExp(`^${name}=(.*)$`, 'm').exec(readFileSync(new URL('./.env', import.meta.url), 'utf8'));
    if (m) process.env[name] = m[1]!.trim();
  } catch {
    // No .env: the value is unset, as for the dev server.
  }
}

const baseURL = process.env.BASE_URL ?? 'http://localhost:4321';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: process.env.CI ? 90_000 : 60_000,
  // One retry on CI: the Vite dev server compiles each page on first request.
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  // Booking windows and "In 2 days" depend on the clock zone; fix it so a UTC runner matches a developer laptop in India.
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure', timezoneId: 'Asia/Kolkata' },
  // CI runs phone + desktop: no test requires tablet, and its one
  // viewport-specific check is skipped on Linux (fonts). Tablet stays local.
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 780 } } },
    ...(process.env.CI ? [] : [{ name: 'tablet', use: { viewport: { width: 768, height: 1024 } } }]),
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
