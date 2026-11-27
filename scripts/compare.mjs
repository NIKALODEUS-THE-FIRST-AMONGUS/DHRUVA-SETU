// Measures the frame rate of the built copy in `dist` against the simulator that is published,
// on this machine, in turns within the same minute. A frame rate measured alone says little here:
// whatever else uses the graphics chip at that moment moves it by a factor of two.
//
//   node scripts/compare.mjs [options]
//
//   --against https://dhruva-setu.vercel.app   the page to compare with (default: the published entry)
//   --ratio 1.25                               pixel ratio of the screen to imitate (default 1)
//   --rounds 3                                 turns for each page (default 3)
//   --uncapped                                 let Chrome draw faster than the screen
//   --query "seed=100010&season=summer"        scene of the built copy (default: this one)
//
// Each turn opens the page in the installed Chrome without a window, 1536 × 864, waits 14 s for
// loading and for the picture to settle, then times the frames of 10 s.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const against = option('against', 'https://dhruva-setu.vercel.app/');
const ratio = Number(option('ratio', '1'));
const rounds = Number(option('rounds', '3'));
const query = option('query', 'seed=100010&season=summer');
const uncapped = args.includes('--uncapped');

const root = path.resolve('dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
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
await new Promise((resolve) => server.listen(4318, '127.0.0.1', resolve));

const pages = [
  ['published', against],
  ['built copy', `http://127.0.0.1:4318/?${query}`],
];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
  ],
});

const rates = { published: [], 'built copy': [] };
for (let round = 1; round <= rounds; round += 1) {
  for (const [name, url] of pages) {
    const context = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: ratio });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForTimeout(14000);
    const stamps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const seen = [];
          const started = performance.now();
          const tick = (now) => {
            seen.push(now);
            if (now - started < 10000) requestAnimationFrame(tick);
            else resolve(seen);
          };
          requestAnimationFrame(tick);
        }),
    );
    const gaps = stamps.slice(1).map((stamp, index) => stamp - stamps[index]).sort((a, b) => a - b);
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const drawn = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const post = window.__debug && window.__debug.postProcessing;
      const share = post && post.getDrawShare ? `, share ${post.getDrawShare().toFixed(1)}` : '';
      return canvas ? `${canvas.width}×${canvas.height}${share}` : 'no canvas';
    });
    const rate = 1000 / mean;
    rates[name].push(rate);
    console.log(
      `turn ${round}  ${name.padEnd(10)}  ${rate.toFixed(1).padStart(5)} frames a second   ` +
        `19 of 20 frames within ${gaps[Math.floor(gaps.length * 0.95)].toFixed(0)} ms, slowest ${gaps[gaps.length - 1].toFixed(0)} ms   ${drawn}`,
    );
    await context.close();
  }
}
await browser.close();
server.close();

const span = (values) => `${Math.min(...values).toFixed(0)} to ${Math.max(...values).toFixed(0)}`;
console.log(`published: ${span(rates.published)} frames a second; built copy: ${span(rates['built copy'])}`);
