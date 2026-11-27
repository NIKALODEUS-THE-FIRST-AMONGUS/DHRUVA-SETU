// Walks through the simulator as a visitor would and reports anything that breaks.
//
//   node scripts/smoke.mjs [label]
//
// It serves the built copy in `dist`, opens it in the installed Chrome without a window, then: picks
// parts, changes the season and the place, casts the pod, opens the hull, runs the slide show, opens
// the settings, and loads the page once more at the size of a phone. Pictures go to
// scripts/shots/<label>/ (ignored by Git). The run fails if the page reports an error.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const label = process.argv[2] || 'smoke';
const root = path.resolve('dist');
const outDir = path.resolve('scripts', 'shots', label);
fs.mkdirSync(outDir, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const urlPath = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  let filePath = path.join(root, urlPath);
  if (!filePath.startsWith(root)) {
    response.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (path.extname(urlPath) || urlPath.startsWith('/_')) {
      response.writeHead(404).end();
      return;
    }
    filePath = path.join(root, 'index.html');
  }
  response.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(response);
});
await new Promise((resolve) => server.listen(4319, '127.0.0.1', resolve));

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const problems = [];
const steps = [];

function watch(page, where) {
  page.on('pageerror', (error) => problems.push(`${where}: page error: ${error.message}`));
  page.on('console', (message) => {
    // The analytics script only exists on the hosting service; its absence here is expected.
    if (message.type() === 'error' && !message.text().includes('404')) problems.push(`${where}: ${message.text().slice(0, 300)}`);
  });
}

async function open(size, query) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  watch(page, `${size.width}x${size.height}`);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('dhruva_setu_onboarded_v2', '1');
    } catch {}
  });
  await page.goto(`http://127.0.0.1:4319/?${query}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await wait(6500);
  return page;
}

async function step(page, name, action, settle = 2500) {
  try {
    await action();
    await wait(settle);
    await page.screenshot({ path: path.join(outDir, `${String(steps.length + 1).padStart(2, '0')}-${name}.png`) });
    steps.push(`ok    ${name}`);
  } catch (error) {
    steps.push(`FAIL  ${name}: ${error.message.split('\n')[0]}`);
    problems.push(`${name}: ${error.message.split('\n')[0]}`);
  }
}

const desk = await open({ width: 1536, height: 864 }, 'seed=100010&season=summer');
await step(desk, 'start', async () => {});
await step(desk, 'pick-hull', () => desk.evaluate(() => window.__debug.selectPart('hull')));
await step(desk, 'pick-winch', () => desk.evaluate(() => window.__debug.selectPart('winch_drum')));
await step(desk, 'pick-pod', () => desk.evaluate(() => window.__debug.selectPart('ctd_sonde')));
await step(desk, 'let-go', () => desk.evaluate(() => window.__debug.deselectPart()));
await step(desk, 'season-winter', async () => {
  await desk.click('#topbar-season-btn');
  await desk.getByRole('option', { name: /winter/i }).click();
}, 3500);
await step(desk, 'season-summer', async () => {
  await desk.click('#topbar-season-btn');
  await desk.getByRole('option', { name: /summer/i }).click();
}, 3000);
await step(desk, 'place-bharati', async () => {
  await desk.click('#topbar-region-btn');
  await desk.getByRole('option', { name: /bharati/i }).click();
}, 3500);
await step(desk, 'place-prydz', async () => {
  await desk.click('#topbar-region-btn');
  await desk.locator('.tb-menu-item').first().click();
}, 2500);
await step(desk, 'cast', () => desk.getByRole('button', { name: /^cast$/i }).click(), 9000);
await step(desk, 'cast-stop', async () => {
  await desk.getByRole('button', { name: /casting/i }).click();
  await desk.evaluate(() => window.__debug.setWinchDepth(0));
  await desk.keyboard.press('2');
}, 3000);
await step(desk, 'hull-open', () => desk.getByRole('button', { name: /open hull/i }).click(), 4000);
await step(desk, 'hull-closed', () => desk.getByRole('button', { name: /hull open/i }).click(), 3000);
await step(desk, 'settings', () => desk.getByRole('button', { name: 'Settings' }).click(), 1500);
await step(desk, 'settings-closed', () => desk.locator('.drawer-close-btn').click(), 800);
await step(desk, 'team', () => desk.getByRole('button', { name: 'Team' }).click(), 1500);
await step(desk, 'team-closed', () => desk.keyboard.press('Escape'), 800);
await step(desk, 'slides', () => desk.click('#topbar-tour-btn'), 6000);
const scene = await desk.evaluate(() => (window.__debug.getScene ? window.__debug.getScene() : null));
await desk.close();

const phone = await open({ width: 390, height: 844 }, 'seed=100002&season=summer');
await step(phone, 'phone', async () => {});
await step(phone, 'phone-views', () => phone.locator('.deck-current').click(), 1200);
await step(phone, 'phone-season', async () => {
  await phone.keyboard.press('Escape');
  await phone.click('#topbar-season-btn');
}, 1200);
await phone.close();

const tablet = await open({ width: 1024, height: 768 }, 'seed=100001&season=spring');
await step(tablet, 'tablet', async () => {});
await tablet.close();

console.log(steps.join('\n'));
console.log('scene at the end:', JSON.stringify(scene));
console.log(problems.length ? `PROBLEMS (${problems.length}):\n${problems.join('\n')}` : 'no problems reported by the page');

await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
