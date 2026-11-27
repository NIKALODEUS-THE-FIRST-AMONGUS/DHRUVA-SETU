// Looks at a built copy of the simulator the way a visitor's browser does: serves the `dist` folder,
// opens it in the installed Chrome without a window, photographs views and measures how long a frame takes.
//
//   node scripts/review.mjs <label> [options]
//
//   --query "seed=4242&season=summer"   added to the address (a fixed scene instead of a random one)
//   --views wide,buoy,top,inside,keel,pod,seal,hull
//                                       which views to photograph (default: wide,buoy,top,pod,seal);
//                                       `inside` is the bench with the electronics, `hull` the opened hull
//   --parts hull,carrier,winch_drum     parts to pick, one after the other, each with its card
//   --depth 5                           metres of line paid out before the pod view
//   --uncapped                          let Chrome draw faster than the screen, to see the headroom
//   --profile                           after the views, switch parts of the scene off one at a time
//                                       and measure again (use with --uncapped)
//   --software                          no graphics chip (SwiftShader)
//   --size 1536x864                     window size
//
// Pictures and numbers go to scripts/shots/<label>/ (ignored by Git).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const label = args[0] && !args[0].startsWith('--') ? args[0] : 'review';
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const software = flag('software');
const uncapped = flag('uncapped');
const query = option('query', '');
const wantedViews = option('views', 'wide,buoy,top,pod,seal').split(',').map((name) => name.trim());
const wantedParts = option('parts', '').split(',').map((name) => name.trim()).filter(Boolean);
const depth = Number(option('depth', '0'));
const [viewWidth, viewHeight] = option('size', '1536x864').split('x').map(Number);

const root = path.resolve('dist');
const outDir = path.resolve('scripts', 'shots', label);
fs.mkdirSync(outDir, { recursive: true });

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
    // A page address falls back to the application; a missing file is a missing file.
    if (path.extname(urlPath) || urlPath.startsWith('/_')) {
      response.writeHead(404).end();
      return;
    }
    filePath = path.join(root, 'index.html');
  }
  response.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(response);
});
await new Promise((resolve) => server.listen(4317, '127.0.0.1', resolve));

const gpuArgs = software
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const paceArgs = uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...gpuArgs, ...paceArgs],
});
const page = await browser.newPage({ viewport: { width: viewWidth, height: viewHeight }, deviceScaleFactor: 1 });

const problems = [];
page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
});
page.on('response', (response) => {
  if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
});
const foreign = new Set();
page.on('request', (request) => {
  const host = new URL(request.url()).host;
  if (host && host !== '127.0.0.1:4317') foreign.add(host);
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function frameTimes(seconds) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const gaps = [];
        let last = performance.now();
        const end = last + duration * 1000;
        function tick(now) {
          gaps.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(tick);
          else resolve(gaps);
        }
        requestAnimationFrame(tick);
      }),
    seconds,
  );
}

function summary(gaps) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const at = (fraction) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
  return {
    frames: gaps.length,
    meanMs: +mean.toFixed(1),
    fps: +(1000 / mean).toFixed(1),
    p50Ms: +at(0.5).toFixed(1),
    p95Ms: +at(0.95).toFixed(1),
    worstMs: +sorted[sorted.length - 1].toFixed(1),
  };
}

async function rendererInfo() {
  return page.evaluate(() => {
    const renderer = window.__debug && window.__debug.renderer;
    if (!renderer) return null;
    const gl = renderer.getContext();
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    let meshes = 0;
    let lights = 0;
    let points = 0;
    if (window.__debug.scene) {
      window.__debug.scene.traverse((object) => {
        if (object.isMesh) meshes += 1;
        if (object.isLight) lights += 1;
        if (object.isPoints) points += 1;
      });
    }
    return {
      gpu: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : 'unknown',
      pixelRatio: +renderer.getPixelRatio().toFixed(2),
      buffer: [renderer.domElement.width, renderer.domElement.height],
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs ? renderer.info.programs.length : null,
      meshes,
      lights,
      points,
      shadowMap: renderer.shadowMap.enabled,
      tier: window.__debug.detectedTier || null,
      loopMs: window.__debug.loopMs ? +window.__debug.loopMs.toFixed(2) : null,
      scene: window.__debug.getScene ? window.__debug.getScene() : null,
      camera: window.__debug.camera ? window.__debug.camera.position.toArray().map((value) => Math.round(value * 10) / 10) : null,
    };
  });
}

// Time the graphics chip spends on a frame, read with the timer the browser offers for it.
async function startGpuTimer() {
  return page.evaluate(() => {
    const renderer = window.__debug && window.__debug.renderer;
    if (!renderer) return false;
    const gl = renderer.getContext();
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!timer) return false;
    const samples = [];
    let pending = [];
    const draw = renderer.render.bind(renderer);
    renderer.render = (scene, camera) => {
      pending = pending.filter((query) => {
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) samples.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(query);
        return false;
      });
      if (pending.length > 8) {
        draw(scene, camera);
        return;
      }
      const query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      draw(scene, camera);
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      pending.push(query);
    };
    window.__gpuSamples = samples;
    return true;
  });
}

async function gpuTime() {
  return page.evaluate(() => {
    const samples = window.__gpuSamples;
    if (!samples || !samples.length) return null;
    const recent = samples.splice(0, samples.length);
    const sorted = [...recent].sort((a, b) => a - b);
    const mean = recent.reduce((sum, value) => sum + value, 0) / recent.length;
    return { meanMs: +mean.toFixed(2), p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2), frames: recent.length };
  });
}

// Key that selects each view, and the name of its picture.
const VIEW_KEYS = {
  wide: ['1', '02-wide'],
  buoy: ['2', '03-buoy'],
  top: ['3', '04-top'],
  inside: ['4', '04b-inside'],
  keel: ['5', '04c-keel'],
  pod: ['6', '05-pod'],
  seal: ['7', '06-seal'],
};

const results = { label, software, uncapped, query, views: {} };
const address = `http://127.0.0.1:4317/${query ? `?${query}` : ''}`;

await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 60000 });
await wait(7000);
await page.screenshot({ path: path.join(outDir, '01-first-visit.png') });
results.views.firstVisit = { frame: summary(await frameTimes(3)), renderer: await rendererInfo() };

// A returning visitor: no invitation to the tutorial.
await page.evaluate(() => {
  try {
    localStorage.setItem('dhruva_setu_onboarded_v2', '1');
  } catch {}
});
await page.reload({ waitUntil: 'domcontentloaded' });
await wait(7000);
const gpuTimed = await startGpuTimer();

for (const viewName of wantedViews) {
  if (viewName === 'hull') {
    // The opened-up hull: press the button of the bottom strip, look, and close it again.
    await page.getByRole('button', { name: /open hull/i }).click();
    await wait(4000);
    await page.screenshot({ path: path.join(outDir, '09-hull-open.png') });
    results.views.hull = { frame: summary(await frameTimes(2)), gpu: gpuTimed ? await gpuTime() : null, renderer: await rendererInfo() };
    await page.getByRole('button', { name: /hull open/i }).click();
    await wait(1500);
    continue;
  }
  const entry = VIEW_KEYS[viewName];
  if (!entry) continue;
  const [key, fileName] = entry;
  await page.keyboard.press(key);
  if (viewName === 'pod' && depth > 0) {
    await page.evaluate((metres) => window.__debug.setWinchDepth(metres), depth);
    await wait(2500);
  }
  await wait(3500);
  await page.screenshot({ path: path.join(outDir, `${fileName}.png`) });
  if (gpuTimed) await gpuTime();
  const frame = summary(await frameTimes(3));
  results.views[viewName] = { frame, gpu: gpuTimed ? await gpuTime() : null, renderer: await rendererInfo() };
  if (viewName === 'pod' && depth > 0) {
    await page.evaluate(() => window.__debug.setWinchDepth(0));
  }
}

if (wantedParts.length) {
  await page.keyboard.press('2');
  await wait(2500);
  for (const partId of wantedParts) {
    await page.evaluate((id) => window.__debug.selectPart(id), partId);
    await wait(2600);
    await page.screenshot({ path: path.join(outDir, `part-${partId}.png`) });
  }
  await page.evaluate(() => window.__debug.deselectPart());
  await wait(1200);
}

if (flag('profile')) {
  // Put one part of the scene on a layer the camera does not see, measure, and bring it back.
  await page.keyboard.press('1');
  await wait(3000);
  const parts = ['(everything)', 'seaIce', 'oceanSurfaceMesh', 'icebergs', 'atmosphere', 'autonomousBuoyRoot', '(shadows)'];
  results.profile = {};
  for (const part of parts) {
    await page.evaluate((name) => {
      const scene = window.__debug.scene;
      if (name === '(shadows)') {
        scene.traverse((object) => {
          if (object.isDirectionalLight) object.castShadow = false;
        });
      } else if (!name.startsWith('(')) {
        const target = scene.getObjectByName(name);
        if (target) target.traverse((object) => object.layers.set(3));
      }
    }, part);
    await wait(1200);
    if (gpuTimed) await gpuTime();
    const frame = summary(await frameTimes(2.5));
    const gpu = gpuTimed ? await gpuTime() : null;
    results.profile[part] = { ...frame, gpuMs: gpu ? gpu.meanMs : null };
    await page.evaluate((name) => {
      const scene = window.__debug.scene;
      if (name === '(shadows)') {
        scene.traverse((object) => {
          if (object.isDirectionalLight) object.castShadow = true;
        });
      } else if (!name.startsWith('(')) {
        const target = scene.getObjectByName(name);
        if (target) target.traverse((object) => object.layers.set(0));
      }
    }, part);
  }
}

results.problems = problems;
results.otherServers = [...foreign];
fs.writeFileSync(path.join(outDir, 'numbers.json'), JSON.stringify(results, null, 2));

const line = (name, entry) =>
  `${name.padEnd(12)} ${String(entry.fps).padStart(6)} fps  mean ${entry.meanMs} ms  p95 ${entry.p95Ms}  worst ${entry.worstMs}`;
for (const [name, view] of Object.entries(results.views)) {
  const renderer = view.renderer || {};
  console.log(`${line(name, view.frame)}  | ratio ${renderer.pixelRatio} ${renderer.buffer} calls ${renderer.calls} tris ${renderer.triangles} programs ${renderer.programs} | processor ${renderer.loopMs} ms, graphics ${view.gpu ? view.gpu.meanMs : '?'} ms | camera ${renderer.camera}`);
}
if (results.profile) {
  console.log('without:');
  for (const [name, entry] of Object.entries(results.profile)) console.log(`  ${line(name, entry)}  graphics ${entry.gpuMs} ms`);
}
console.log('scene:', JSON.stringify(results.views.firstVisit.renderer && results.views.firstVisit.renderer.scene));
console.log('problems:', JSON.stringify(problems));

await browser.close();
server.close();
