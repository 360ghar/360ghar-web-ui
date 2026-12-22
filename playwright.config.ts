import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig, devices } from '@playwright/test';

// Node builds some fixtures (visit dates); give it the same zone as the browser.
process.env.TZ = 'Asia/Kolkata';

// The specs must see the values of the dev server. The owner AI tools flag changes the tools list, and the two 360 Tours
// store URLs add store badges next to "Create 360 tour". The dev server (astro dev, Vite mode "development") reads these
// files in this order, a later file over an earlier one, and a value of the shell over all files. parseEnv removes
// quotes as Vite does. Vite is not a direct dependency, so its loadEnv cannot be imported here.
const ENV_FILES = ['.env', '.env.local', '.env.development', '.env.development.local'];
const fromFiles: Record<string, string> = {};
for (const file of ENV_FILES) {
  let text: string;
  try {
    text = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
  } catch {
    continue; // No such file: the dev server skips it too.
  }
  Object.assign(fromFiles, parseEnv(text));
}
for (const name of ['PUBLIC_AI_OWNER_TOOLS', 'PUBLIC_TOURS_APP_STORE_URL', 'PUBLIC_TOURS_PLAY_STORE_URL']) {
  const value = fromFiles[name];
  if (process.env[name] !== undefined || value === undefined) continue;
  // Vite expands $NAME and ${NAME} in the env files; parseEnv does not. Stop, so the specs never test another value.
  if (value.includes('$')) throw new Error(`${name} in an env file has a $: only Vite expands it. Set ${name} in the shell.`);
  process.env[name] = value;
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
