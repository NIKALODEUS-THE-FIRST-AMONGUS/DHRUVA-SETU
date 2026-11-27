// Measures how long the page stands still the first time something is done: a part picked, the
// hull opened, a view of something that has not been drawn yet.
//
//   node scripts/first-use.mjs [--compare] [--repeat 3] [--actions pick,open,...] [--size 390x844@1] [--dir dist] [--profile pick]
//
// It serves the built copy in `dist` and opens it in the installed Chrome without a window. Each
// action gets a browser of its own, freshly started, because only the first time counts: a browser
// that has built a shader once keeps it for every page it opens afterwards. What is reported is the
// longest gap between two frames in the four seconds after the action, which is what a visitor
// feels as a pause.
// With --compare every action is measured in turns with the warm-up of the scene (VFXScene.jsx,
// `warmUp`) and without it, so that both see the same machine at the same moment. With --profile
// the processor is watched during one action and the functions it spent its time in are listed
// (a copy built with `vite build --minify false` gives their names).
// It reports figures and never fails: a busy machine moves them by a factor of two or more, so
// the least of several rounds is the one to read.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const root = path.resolve(option('--dir', 'dist'));
const [, width, height, ratio] = option('--size', '390x844@1').match(/^(\d+)x(\d+)@([\d.]+)$/);
const touch = option('--touch', Number(width) < 1000 ? 'yes' : 'no') === 'yes';
const profiled = option('--profile', '');
const repeat = Number(option('--repeat', '1'));
// In turns with the warm-up switched off, so that both are measured on the same machine at the same moment.
const compare = args.includes('--compare');

const ACTIONS = {
  pick: "window.__debug.selectPart('hull')",
  'pick-carrier': "window.__debug.selectPart('carrier')",
  open: 'window.__debug.openHull(true)',
  bench: "window.__debug.setView('electronics')",
  keel: "window.__debug.setView('keel')",
  cast: "window.__debug.cast(); window.__debug.setView('ctd')",
  winter: "window.__debug.setSeason('winter')",
  seal: "window.__debug.setView('seal')",
  nothing: 'void 0',
};
const names = option('--actions', 'pick,pick-carrier,open,bench,keel,cast,winter,seal,nothing').split(',');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const urlPath = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  let filePath = path.join(root, urlPath);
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
await new Promise((resolve) => server.listen(4327, '127.0.0.1', resolve));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

console.log(`${path.basename(root)}, ${width} × ${height} at ${ratio}${compare ? ', with the warm-up and without it in turns' : ''}`);
const middle = (values) => values.slice().sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];

async function once(name, warm, profile) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: Number(ratio), hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((noWarmUp) => {
    try {
      localStorage.setItem('dhruva_setu_onboarded_v2', '1');
    } catch {}
    if (noWarmUp) window.__debug = { noWarmUp: true };
    // Every gap between two frames, from the first frame on.
    window.__gaps = [];
    let last = performance.now();
    const tick = (now) => {
      window.__gaps.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, !warm);
  await page.goto('http://127.0.0.1:4327/?seed=100010&season=summer', { waitUntil: 'domcontentloaded' });
  // Until the page has timed the machine and, where it does, warmed up: at most half a minute.
  for (let tries = 0; tries < 60; tries += 1) {
    await wait(500);
    const ready = await page.evaluate(() => window.__gaps.length > 120 && !!window.__debug?.detectedTier);
    if (ready && tries >= 16) break;
  }
  const loadGap = await page.evaluate(() => Math.round(Math.max(0, ...window.__gaps.slice(30))));
  let client = null;
  if (profile) {
    client = await context.newCDPSession(page);
    await client.send('Profiler.enable');
    await client.send('Profiler.setSamplingInterval', { interval: 500 });
    await client.send('Profiler.start');
  }
  const before = await page.evaluate(() => ({ shaders: window.__debug.renderer?.info.programs.length ?? 0, warmUp: window.__debug.warmUp || null }));
  await page.evaluate(`window.__gaps.length = 0; ${ACTIONS[name]}`);
  await wait(4000);
  const pause = await page.evaluate(() => Math.round(Math.max(0, ...window.__gaps)));
  const shadersAfter = await page.evaluate(() => window.__debug.renderer?.info.programs.length ?? 0);
  if (client) {
    const { profile: taken } = await client.send('Profiler.stop');
    const self = new Map();
    const byId = new Map(taken.nodes.map((node) => [node.id, node]));
    taken.samples.forEach((id, index) => {
      const node = byId.get(id);
      const file = node.callFrame.url.split('/').pop().split('?')[0];
      const key = `${node.callFrame.functionName || '(anonymous)'}${file ? `  [${file}]` : ''}`;
      self.set(key, (self.get(key) || 0) + (taken.timeDeltas[index] || 0));
    });
    console.log(`  where the processor was during "${name}":`);
    [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22).forEach(([key, micros]) => console.log(`    ${String(Math.round(micros / 1000)).padStart(6)} ms  ${key}`));
  }
  if (errors.length) console.log(`  ${name}: page errors: ${errors.join(' | ')}`);
  await context.close();
  await browser.close();
  return { pause, loadGap, built: shadersAfter - before.shaders, warmUp: before.warmUp };
}

for (const name of names) {
  const withWarmUp = [];
  const without = [];
  for (let round = 0; round < repeat; round += 1) {
    withWarmUp.push(await once(name, true, profiled === name && round === 0));
    if (compare) without.push(await once(name, false, false));
  }
  const line = (label, runs) => {
    const pauses = runs.map((run) => run.pause);
    const built = runs.map((run) => run.built);
    const warm = runs.map((run) => (run.warmUp ? `${run.warmUp.ms} ms for ${run.warmUp.shaders}` : 'none'));
    return `    ${label.padEnd(16)} pause: least ${String(Math.min(...pauses)).padStart(5)} ms, middle ${String(middle(pauses)).padStart(5)} ms  (${pauses.join(', ')})   shaders built at that moment: ${built.join(', ')}   warm-up: ${warm.join(' | ')}   coming up: ${runs.map((run) => run.loadGap).join(', ')}`;
  };
  console.log(`  ${name}`);
  console.log(line(compare ? 'with warm-up' : 'as built', withWarmUp));
  if (compare) console.log(line('without', without));
}
server.close();
