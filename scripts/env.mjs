import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const OUT = path.join(ROOT, 'out');
export const PAGE = 'file://' + path.join(ROOT, 'index.html');
export const LIVE = 'https://carreiras.ifood.com.br/jobs/';

// Usa o Chromium que o `npx playwright install chromium` baixou.
// PLAYWRIGHT_CHROMIUM define um caminho alternativo, se preciso.
export function launch() {
  const exec = process.env.PLAYWRIGHT_CHROMIUM || undefined;
  return chromium.launch({ executablePath: exec, args: ['--no-sandbox'] });
}
