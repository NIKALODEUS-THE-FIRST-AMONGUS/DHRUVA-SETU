// Walks through the simulator as a visitor would and reports anything that breaks.
//
//   node scripts/smoke.mjs [label]
//
// It serves the built copy in `dist`, opens it in the installed Chrome without a window, then: picks
// parts, changes the season and the place, casts the pod, opens the hull, looks at the electronics,
// opens the settings, the guide and the slide show, and loads the page once more at the size of a
// phone and of a tablet. Last it measures the two strips at every width from a small phone to a wide
// desk: nothing may overlap, run off the edge or be squeezed to nothing.
// Pictures go to scripts/shots/<label>/ (ignored by Git). The run fails if anything is wrong.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const label = process.argv[2] || 'smoke';
const root = path.resolve('dist');
const outDir = path.resolve('scripts', 'shots', label);
fs.mkdirSync(outDir, { recursive: true });

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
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

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

// ── A desk ──────────────────────────────────────────────────────────────────────────────────────
const desk = await open({ width: 1536, height: 864 }, 'seed=100010&season=summer');
await step(desk, 'start', async () => {
  const info = await desk.evaluate(() => window.__debug.getSceneInfo());
  expect(info && info.state === 'NORMAL' && info.castAllowed, `a summer scene should be open water, got ${JSON.stringify(info)}`);
});
await step(desk, 'pick-hull', () => desk.evaluate(() => window.__debug.selectPart('hull')));
await step(desk, 'pick-carrier', () => desk.evaluate(() => window.__debug.selectPart('carrier')), 3200);
await step(desk, 'pick-winch', () => desk.evaluate(() => window.__debug.selectPart('winch_drum')), 3200);
await step(desk, 'pick-pod', () => desk.evaluate(() => window.__debug.selectPart('ctd_sonde')), 3200);
await step(desk, 'card-closed', async () => {
  await desk.locator('.pi-close').click();
  await wait(600);
  expect((await desk.locator('.pi-card').count()) === 0, 'the card of a part did not close');
});
await step(desk, 'season-winter', async () => {
  await desk.click('#topbar-season-btn');
  await desk.getByRole('option', { name: /winter/i }).click();
  await wait(2500);
  const info = await desk.evaluate(() => window.__debug.getSceneInfo());
  expect(info.state === 'ICE' && !info.castAllowed, `winter should freeze the buoy in, got ${JSON.stringify(info)}`);
  expect(await desk.getByRole('button', { name: /no cast/i }).isDisabled(), 'the cast button should be off in the ice');
}, 2500);
await step(desk, 'season-summer', async () => {
  await desk.click('#topbar-season-btn');
  await desk.getByRole('option', { name: /summer/i }).click();
}, 3500);
await step(desk, 'place-bharati', async () => {
  await desk.click('#topbar-region-btn');
  await desk.locator('.tb-menu-item').nth(1).click();
  await wait(1500);
  expect((await desk.locator('#topbar-region-btn').innerText()).includes('BHARATI'), 'the place did not change to Bharati');
}, 2500);
await step(desk, 'place-prydz', async () => {
  await desk.click('#topbar-region-btn');
  await desk.locator('.tb-menu-item').first().click();
}, 2500);
await step(desk, 'cast', async () => {
  await desk.getByRole('button', { name: /^cast$/i }).click();
  await wait(9000);
  const pod = await desk.evaluate(() => window.__debug.getPod());
  expect(pod.lineOut > 3, `the pod should be on its way down, got ${JSON.stringify(pod)}`);
}, 500);
await step(desk, 'electronics', () => desk.keyboard.press('4'), 4000);
await step(desk, 'hull-open', async () => {
  await desk.keyboard.press('2');
  await wait(1500);
  await desk.getByRole('button', { name: /open hull/i }).click();
}, 4000);
await step(desk, 'hull-closed', () => desk.getByRole('button', { name: /hull open/i }).click(), 3000);
await step(desk, 'settings', () => desk.getByRole('button', { name: 'Settings', exact: true }).click(), 1500);
await step(desk, 'settings-closed', async () => {
  await desk.locator('.set-close').click();
  await wait(700);
  expect((await desk.locator('.set').count()) === 0, 'the settings did not close');
}, 300);
await step(desk, 'about', () => desk.getByRole('button', { name: 'About', exact: true }).click(), 1500);
await step(desk, 'about-closed', () => desk.keyboard.press('Escape'), 800);
await step(desk, 'guide', () => desk.keyboard.press('h'), 1200);
await step(desk, 'guide-closed', () => desk.locator('.guide-close').click(), 600);
await step(desk, 'slides', () => desk.click('#topbar-tour-btn'), 6000);
await step(desk, 'slide-ice', () => desk.locator('.ss-pip').nth(4).click(), 6000);
await step(desk, 'slides-ended', async () => {
  await desk.keyboard.press('Escape');
  await wait(2500);
  const info = await desk.evaluate(() => window.__debug.getSceneInfo());
  expect(info.season === 'summer', `the season of the visit should come back after the slides, got ${info.season}`);
}, 500);
const scene = await desk.evaluate(() => (window.__debug.getScene ? window.__debug.getScene() : null));
await desk.close();

// ── A phone and a tablet ────────────────────────────────────────────────────────────────────────
const phone = await open({ width: 390, height: 844 }, 'seed=100002&season=summer');
await step(phone, 'phone', async () => {});
await step(phone, 'phone-views', () => phone.locator('.deck-current').click(), 1200);
await step(phone, 'phone-season', async () => {
  await phone.keyboard.press('Escape');
  await phone.click('#topbar-season-btn');
}, 1200);
await step(phone, 'phone-part', async () => {
  await phone.keyboard.press('Escape');
  await phone.evaluate(() => window.__debug.selectPart('hull'));
}, 3000);
await phone.close();

const tablet = await open({ width: 1024, height: 768 }, 'seed=100001&season=spring');
await step(tablet, 'tablet', async () => {});
await tablet.close();

// ── The two strips at every width ───────────────────────────────────────────────────────────────
const ruler = await open({ width: 1536, height: 864 }, 'seed=100010&season=summer');
const widths = [];
for (let width = 320; width <= 1920; width += 20) widths.push(width);
let layoutFaults = 0;
for (const place of ['prydz', 'bharati']) {
  await ruler.evaluate((name) => window.__debug.setArea(name), place);
  await wait(600);
  for (const width of widths) {
    await ruler.setViewportSize({ width, height: width < 700 ? 844 : 864 });
    await wait(140);
    const faults = await ruler.evaluate(() => {
      const visible = (element) => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
      };
      const found = [];
      const check = (strip, selector) => {
        const boxes = [...document.querySelectorAll(selector)].filter(visible).map((element) => {
          const box = element.getBoundingClientRect();
          return { name: element.id || element.className.toString().split(' ').slice(0, 2).join('.'), left: box.left, right: box.right, top: box.top, bottom: box.bottom };
        });
        boxes.forEach((box) => {
          if (box.right > window.innerWidth + 0.5 || box.left < -0.5) found.push(`${strip}: ${box.name} runs off the edge`);
        });
        for (let first = 0; first < boxes.length; first += 1) {
          for (let second = first + 1; second < boxes.length; second += 1) {
            const a = boxes[first];
            const b = boxes[second];
            const sameRow = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
            if (sameRow && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1) found.push(`${strip}: ${a.name} overlaps ${b.name}`);
          }
        }
      };
      check('top', '.tb-brand, .tb .tb-select-btn, .tb .tb-toggle, .tb .tb-tour, .tb .tb-readouts, .tb .tb-chip, .tb .tb-icon-btn');
      check('bottom', '.deck-readout, .deck-step, .deck-strip, .deck-current, .deck-action');
      const placeName = document.querySelector('#topbar-region-btn .tb-select-value');
      const pin = document.querySelector('#topbar-region-btn svg');
      if (placeName.clientWidth < Math.min(placeName.scrollWidth, 44)) found.push(`top: the name of the place is squeezed to ${placeName.clientWidth}px of ${placeName.scrollWidth}`);
      if (pin.getBoundingClientRect().width < 12) found.push('top: the pin of the place is squashed');
      if (document.documentElement.scrollWidth > window.innerWidth) found.push('the page scrolls sideways');
      return found;
    });
    if (faults.length) {
      layoutFaults += 1;
      problems.push(`${width}px, ${place}: ${[...new Set(faults)].join('; ')}`);
    }
  }
}
steps.push(`${layoutFaults === 0 ? 'ok   ' : 'FAIL '} strips at ${widths.length} widths, two places (${layoutFaults} with faults)`);
await ruler.close();

console.log(steps.join('\n'));
console.log('scene at the end:', JSON.stringify(scene));
console.log(problems.length ? `problems:\n  ${problems.join('\n  ')}` : 'no problems');

await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
