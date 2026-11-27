// Walks the simulator through its states on phones and tablets, as a finger would use it, and reports
// what a hand or an eye would stumble over.
//
//   node scripts/devices.mjs [label] [--only phone-390 | --only walks] [--no-pictures]
//
// It serves the built copy in `dist` and opens it in the installed Chrome without a window, once for
// each screen of the list below, with touch and the pixel ratio of such a screen. In every state it
// measures: nothing may run off the screen or make the page scroll sideways; no two controls may
// overlap; every control a finger must hit is at least 40 px in both directions; no control may lie
// under anything but a panel that was opened over it, nor hang out of the strip it belongs to; what
// stands beside the picture (the card of a part, the guide, the invitation, the card of the drift)
// may not lie on a strip or on each other; the words of the strips may not run into each other or
// under a button; a panel must lie inside the screen and scroll if it is taller; no label may be cut
// to nothing.
// Last, each of the three arrangements for a finger (phone, phone on its side, tablet) is walked
// through every width it can have, as the page stands when it has just been opened.
// Pictures go to scripts/shots/<label>/ (ignored by Git). The run fails if anything is wrong.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const label = args[0] && !args[0].startsWith('--') ? args[0] : 'devices';
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const pictures = !args.includes('--no-pictures');
const root = path.resolve('dist');
const outDir = path.resolve('scripts', 'shots', label);
fs.mkdirSync(outDir, { recursive: true });

const SCREENS = [
  { name: 'phone-320', width: 320, height: 568, ratio: 2 },
  { name: 'phone-360', width: 360, height: 640, ratio: 3 },
  { name: 'phone-390', width: 390, height: 844, ratio: 3 },
  { name: 'phone-412', width: 412, height: 915, ratio: 2.6 },
  { name: 'phone-wide-568', width: 568, height: 320, ratio: 2 },
  { name: 'phone-wide-667', width: 667, height: 375, ratio: 2 },
  { name: 'phone-wide-844', width: 844, height: 390, ratio: 3 },
  { name: 'tablet-700', width: 700, height: 1000, ratio: 2 },
  { name: 'tablet-768', width: 768, height: 1024, ratio: 2 },
  { name: 'tablet-820', width: 820, height: 1180, ratio: 2 },
  { name: 'tablet-912', width: 912, height: 1368, ratio: 2 },
  { name: 'tablet-wide-1024', width: 1024, height: 768, ratio: 2 },
  { name: 'tablet-wide-1180', width: 1180, height: 820, ratio: 2 },
].filter((screen) => !only || screen.name === only);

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
await new Promise((resolve) => server.listen(4324, '127.0.0.1', resolve));

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const problems = [];
const lines = [];

/** Everything a finger or an eye would stumble over in the page as it stands. */
function measure() {
  const faults = [];
  const viewWidth = window.innerWidth;
  const viewHeight = window.innerHeight;
  const CONTROLS = 'button, a[href], input, [role="button"], [role="option"]';
  // Opened over the page, to be closed again. These may lie on anything; what lies under them cannot
  // be reached and is not judged.
  const COVERS = '.sheet, .sheet-veil, .modal-overlay, .tb-menu, .set';
  // Standing on the page beside the picture. These may not lie on each other, nor on a strip.
  const STANDING = ['.pi-card', '.guide', '.invite', '.hud', '.ss-card'];
  const STRIPS = [
    ['.tb', 'the top strip'],
    ['.deck-bar', 'the bottom strip'],
    ['.ss-top', 'the strip of the slide show'],
    ['.ss-bottom', 'the line under the slide show'],
  ];

  const shown = (element) => {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    // Something faded out is gone, whichever of the boxes around it was faded.
    for (let node = element; node; node = node.parentElement) {
      if (Number(getComputedStyle(node).opacity) < 0.05) return false;
    }
    const box = element.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return false;
    // Inside a scrolled panel a control may be out of sight; it is then not in the way of anything.
    return box.bottom > 0 && box.top < viewHeight && box.right > 0 && box.left < viewWidth;
  };
  const nameOf = (element) => {
    const words = (element.getAttribute('aria-label') || element.innerText || element.title || '').trim().split('\n')[0].slice(0, 28);
    const kind = element.id ? `#${element.id}` : `.${String(element.className.baseVal ?? element.className).split(' ')[0] || element.tagName.toLowerCase()}`;
    return `${kind}${words ? ` "${words}"` : ''}`;
  };
  // How far two boxes lie on each other, across and down. Less than nothing if they do not.
  const shared = (a, b) => ({
    across: Math.min(a.right, b.right) - Math.max(a.left, b.left),
    down: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
  });
  const onEachOther = (a, b) => {
    const { across, down } = shared(a, b);
    return across > 2 && down > 2;
  };
  // What the frames around a box leave of it: a panel that scrolls shows only a part of what it
  // holds, a label that is cut shows only its beginning. Frames as large as the screen are passed
  // over, so that what runs off the screen is still seen to do so.
  const inSight = (firstFrame, own) => {
    const box = { left: own.left, top: own.top, right: own.right, bottom: own.bottom };
    for (let frame = firstFrame; frame; frame = frame.parentElement) {
      const style = getComputedStyle(frame);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      const edge = frame.getBoundingClientRect();
      if (edge.width >= viewWidth && edge.height >= viewHeight) continue;
      box.left = Math.max(box.left, edge.left);
      box.top = Math.max(box.top, edge.top);
      box.right = Math.min(box.right, edge.right);
      box.bottom = Math.min(box.bottom, edge.bottom);
    }
    return box.right - box.left >= 1 && box.bottom - box.top >= 1 ? box : null;
  };
  const onScreen = (box) => ({
    left: Math.max(box.left, 0),
    top: Math.max(box.top, 0),
    right: Math.min(box.right, viewWidth),
    bottom: Math.min(box.bottom, viewHeight),
  });
  const topAt = (box) => document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);

  // ── The controls ──
  const controls = [...document.querySelectorAll(CONTROLS)]
    .filter(shown)
    .map((element) => {
      const box = element.getBoundingClientRect();
      const sight = inSight(element.parentElement, box);
      return { element, box, sight: sight && onScreen(sight), name: nameOf(element) };
    })
    .filter((control) => control.sight && control.sight.right - control.sight.left >= 1 && control.sight.bottom - control.sight.top >= 1);
  controls.forEach((control) => {
    // What would take a tap in the middle of the part that is in sight.
    const hit = topAt(control.sight);
    control.live = !!hit && (hit === control.element || control.element.contains(hit));
    control.under = control.live ? null : hit;
  });

  controls.forEach(({ element, box, name, live, under }) => {
    if (!live) {
      // Under a panel that was opened over the page a control cannot be hit and is not judged.
      // Under anything else it is lost.
      if (under && !under.closest(COVERS)) {
        const what = under.closest(`${CONTROLS}, ${STANDING.join(', ')}, .tb, .deck-bar, .ss-top, .ss-bottom`) || under;
        faults.push(`${name} lies under ${nameOf(what)}`);
      }
      return;
    }
    if (box.left < -0.5 || box.right > viewWidth + 0.5) faults.push(`${name} runs off the side (${Math.round(box.left)}..${Math.round(box.right)} of ${viewWidth})`);
    if (box.top < -0.5 || box.bottom > viewHeight + 0.5) {
      const scroller = element.closest('.pi-card, .set, .about-card, .deck-sheet, .tb-menu, .ss-card, .guide');
      if (!scroller) faults.push(`${name} runs off the top or the bottom (${Math.round(box.top)}..${Math.round(box.bottom)} of ${viewHeight})`);
    }
    const slider = element.matches('input[type="range"]');
    const least = slider ? 28 : 40;
    if (box.height < least - 0.5 || (!slider && box.width < least - 0.5)) {
      faults.push(`${name} is ${Math.round(box.width)} × ${Math.round(box.height)} px: small for a finger`);
    }
    const text = element.querySelector(':scope > span:not([aria-hidden])');
    if (text && text.scrollWidth > text.clientWidth + 1 && text.clientWidth < 20 && getComputedStyle(text).display !== 'none') {
      faults.push(`${name}: its label is cut to ${text.clientWidth} px`);
    }
  });

  // Two controls on top of each other matter only where both can be hit.
  const live = controls.filter((control) => control.live);
  for (let first = 0; first < live.length; first += 1) {
    for (let second = first + 1; second < live.length; second += 1) {
      const a = live[first];
      const b = live[second];
      if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
      const { across, down } = shared(a.sight, b.sight);
      if (across > 2 && down > 2) faults.push(`${a.name} and ${b.name} overlap by ${Math.round(across)} × ${Math.round(down)} px`);
    }
  }

  // ── The strips ──
  const strips = STRIPS.map(([selector, name]) => ({ element: document.querySelector(selector), name }))
    .filter((strip) => strip.element && shown(strip.element))
    .map((strip) => ({ ...strip, box: strip.element.getBoundingClientRect() }));
  strips.forEach((strip) => {
    // A strip holds what belongs to it: a control that hangs out of it has been pushed out by the others.
    controls.forEach(({ element, box, name }) => {
      if (!strip.element.contains(element) || element.closest('.tb-menu')) return;
      const out = Math.max(strip.box.left - box.left, box.right - strip.box.right, strip.box.top - box.top, box.bottom - strip.box.bottom);
      if (out > 1) faults.push(`${name} hangs ${Math.round(out)} px out of ${strip.name}`);
    });
  });

  // ── What stands on the page beside the picture ──
  const standing = STANDING.flatMap((selector) => [...document.querySelectorAll(selector)])
    .filter(shown)
    .map((element) => ({ element, box: element.getBoundingClientRect(), name: `.${String(element.className).split(' ').find((word) => STANDING.includes(`.${word}`))}` }));
  for (let first = 0; first < standing.length; first += 1) {
    for (let second = first + 1; second < standing.length; second += 1) {
      const { across, down } = shared(standing[first].box, standing[second].box);
      if (across > 2 && down > 2) faults.push(`${standing[first].name} and ${standing[second].name} lie on each other (${Math.round(across)} × ${Math.round(down)} px)`);
    }
  }
  // A menu may drop over what stands on the page, but like it must end before the next strip.
  const menus = [...document.querySelectorAll('.tb-menu')].filter(shown).map((element) => ({ box: element.getBoundingClientRect(), name: '.tb-menu' }));
  [...standing, ...menus].forEach((panel) => {
    strips.forEach((strip) => {
      const { across, down } = shared(panel.box, strip.box);
      if (across > 2 && down > 2) faults.push(`${panel.name} and ${strip.name} lie on each other (${Math.round(across)} × ${Math.round(down)} px)`);
    });
  });

  // ── The words of the strips, of the card of the drift and of the invitation ──
  // Where each run of text is drawn, less what is cut off. Two runs on each other, or a run under
  // a button that is not its own, is what a strip looks like when it holds more than it has room for.
  const words = [];
  document.querySelectorAll('.tb, .deck-bar, .ss-top, .ss-bottom, .hud, .invite').forEach((region) => {
    if (!shown(region)) return;
    const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const holder = node.parentElement;
      if (!node.nodeValue.trim() || holder.closest('.tb-menu') || !shown(holder)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const drawn = range.getBoundingClientRect();
      if (drawn.width < 1 || drawn.height < 1) continue;
      const box = inSight(holder, drawn);
      if (!box) continue;
      // Under a panel that was opened over the page the words are not read.
      const above = topAt(onScreen(box));
      if (above && above.closest(COVERS) && !holder.closest(COVERS)) continue;
      // The box of a line is taller than its letters: two lines close under each other do not collide.
      const lean = (box.bottom - box.top) * 0.3;
      words.push({ holder, box, core: { left: box.left, right: box.right, top: box.top + lean, bottom: box.bottom - lean }, text: node.nodeValue.trim().slice(0, 24) });
    }
  });
  words.forEach((run) => {
    if (run.box.left < -0.5 || run.box.right > viewWidth + 0.5) faults.push(`the words "${run.text}" run off the side (${Math.round(run.box.left)}..${Math.round(run.box.right)} of ${viewWidth})`);
    live.forEach((control) => {
      if (control.element.contains(run.holder) || control.element.closest('.tb-menu')) return;
      if (onEachOther(run.core, control.sight)) faults.push(`the words "${run.text}" and ${control.name} lie on each other`);
    });
  });
  for (let first = 0; first < words.length; first += 1) {
    for (let second = first + 1; second < words.length; second += 1) {
      const a = words[first];
      const b = words[second];
      if (a.holder === b.holder || a.holder.contains(b.holder) || b.holder.contains(a.holder)) continue;
      if (onEachOther(a.core, b.core)) faults.push(`the words "${a.text}" and "${b.text}" lie on each other`);
    }
  }

  // ── The panels ──
  const scrolls = (element) => /(auto|scroll)/.test(getComputedStyle(element).overflowY);
  [...document.querySelectorAll('.pi-card, .set, .about-card, .deck-sheet, .tb-menu, .ss-card, .guide, .invite, .hud')]
    .filter(shown)
    .forEach((panel) => {
      const box = panel.getBoundingClientRect();
      const name = `.${String(panel.className).split(' ')[0]}`;
      if (box.left < -0.5 || box.right > viewWidth + 0.5 || box.top < -0.5 || box.bottom > viewHeight + 0.5) {
        faults.push(`${name} does not lie inside the screen (${Math.round(box.left)},${Math.round(box.top)} to ${Math.round(box.right)},${Math.round(box.bottom)} of ${viewWidth} × ${viewHeight})`);
      }
      // A panel scrolls itself, or keeps its head still and scrolls the part below it. That part
      // must then end where the panel ends, or its last lines could never be brought into sight.
      const part = scrolls(panel) ? panel : [...panel.querySelectorAll('.sheet-body, .set-scroll, .ss-scroll')].find(shown);
      if (part && part !== panel) {
        const inner = part.getBoundingClientRect();
        if (inner.top < box.top - 1 || inner.bottom > box.bottom + 1) faults.push(`${name}: the part that scrolls is taller than the panel around it`);
      } else if (!part && panel.scrollHeight > panel.clientHeight + 2) {
        faults.push(`${name} holds more than it shows and does not scroll`);
      }
    });

  if (document.documentElement.scrollWidth > viewWidth + 1) faults.push(`the page scrolls sideways (${document.documentElement.scrollWidth} of ${viewWidth})`);
  if (document.documentElement.scrollHeight > viewHeight + 1) faults.push(`the page scrolls down (${document.documentElement.scrollHeight} of ${viewHeight})`);
  return [...new Set(faults)];
}

for (const screen of SCREENS) {
  const context = await browser.newContext({
    viewport: { width: screen.width, height: screen.height },
    deviceScaleFactor: screen.ratio,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(`${screen.name}: page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('404')) problems.push(`${screen.name}: ${message.text().slice(0, 200)}`);
  });
  await page.goto('http://127.0.0.1:4324/?seed=100010&season=summer', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await wait(7000);

  // Waits until the interface stands still. The first time a part is picked the page stands still
  // for a moment itself (the inside of the hull is drawn for the first time), and a panel measured
  // while it is still coming in or going out would be measured where it never rests.
  const still = async () => {
    let before = null;
    for (let tries = 0; tries < 30; tries += 1) {
      const now = await page.evaluate(() =>
        [...document.querySelectorAll('.tb, .deck, .hud, .invite, .guide, .pi-card, .set, .sheet, .sheet-veil, .about-card, .ss-top, .ss-card, .tb-menu')]
          .map((element) => {
            const box = element.getBoundingClientRect();
            return [element.className, Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height), getComputedStyle(element).opacity].join(' ');
          })
          .join('|')
      );
      if (now === before) return;
      before = now;
      await wait(160);
    }
  };

  let count = 0;
  const state = async (name, action, settle = 1400) => {
    count += 1;
    try {
      if (action) await action();
      await wait(settle);
      await still();
      const faults = await page.evaluate(measure);
      if (pictures) {
        await page.screenshot({ path: path.join(outDir, `${screen.name}-${String(count).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 72, scale: 'css' });
      }
      lines.push(`${faults.length ? 'FAIL ' : 'ok   '} ${screen.name.padEnd(17)} ${name}${faults.length ? `\n        ${faults.join('\n        ')}` : ''}`);
      faults.forEach((fault) => problems.push(`${screen.name}, ${name}: ${fault}`));
    } catch (error) {
      lines.push(`FAIL  ${screen.name.padEnd(17)} ${name}: ${error.message.split('\n')[0]}`);
      problems.push(`${screen.name}, ${name}: ${error.message.split('\n')[0]}`);
    }
  };
  const tap = (selector) => page.locator(selector).first().tap();
  const escape = async () => {
    await page.keyboard.press('Escape');
    await wait(500);
  };

  await state('start');
  await state('views', async () => {
    // On a narrow screen the views are behind one button; on a wide one they are all on the strip.
    if (await page.locator('.deck-current').isVisible()) await tap('.deck-current');
    else await page.locator('.deck-cam').nth(1).tap();
  });
  await state('season-menu', async () => {
    await escape();
    await tap('#topbar-season-btn');
  });
  await state('place-menu', async () => {
    await escape();
    await tap('#topbar-region-btn');
  });
  await state('part-hull', async () => {
    await escape();
    await page.evaluate(() => window.__debug.selectPart('hull'));
  }, 3200);
  await state('part-carrier', () => page.evaluate(() => window.__debug.selectPart('carrier')), 3400);
  await state('settings', async () => {
    await page.evaluate(() => window.__debug.deselectPart());
    await wait(400);
    await page.getByRole('button', { name: 'Settings', exact: true }).tap();
  });
  await state('about', async () => {
    await escape();
    await page.getByRole('button', { name: 'About', exact: true }).tap();
  });
  await state('guide', async () => {
    await escape();
    await page.keyboard.press('h');
  });
  // The guide asks for a part to be picked: the two must find room beside each other, or take turns.
  await state('guide-part', () => page.evaluate(() => window.__debug.selectPart('hull')), 3200);
  await state('cast', async () => {
    await page.evaluate(() => window.__debug.deselectPart());
    await escape();
    await page.evaluate(() => {
      window.__debug.cast();
      window.__debug.setView('ctd');
    });
  }, 5000);
  await state('hull-open', () => page.evaluate(() => window.__debug.openHull(true)), 3500);
  await state('slides', async () => {
    await page.evaluate(() => window.__debug.openHull(false));
    await wait(600);
    await tap('#topbar-tour-btn');
  }, 4500);
  await state('slides-folded', async () => {
    // Only the card of a phone held upright folds away; elsewhere this state is the open slide again.
    const fold = page.locator('.ss-fold');
    if (await fold.isVisible()) await fold.tap();
  }, 900);
  await state('winter', async () => {
    await escape();
    await wait(1800);
    await page.evaluate(() => window.__debug.setSeason('winter'));
  }, 3500);

  await context.close();
}

// ── Every width ─────────────────────────────────────────────────────────────────────────────────
// The strips give way in steps as the screen narrows. Between two screens of the list there is room
// for a step to be missing, so each arrangement for a finger is walked from its narrowest width to
// its widest, as the page stands when it has just been opened. On top of what is measured in every
// state, the name of the place has to be whole: it is the first thing to be cut when a strip is full.
const WALKS = [
  { name: 'phone', height: 844, from: 320, to: 699, step: 10 },
  { name: 'short', height: 375, from: 568, to: 1000, step: 16 },
  { name: 'tablet', height: 1000, from: 700, to: 1179, step: 12 },
];
for (const walk of !only || only === 'walks' ? WALKS : []) {
  const context = await browser.newContext({
    viewport: { width: walk.from, height: walk.height },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(`${walk.name}, every width: page error: ${error.message}`));
  await page.goto('http://127.0.0.1:4324/?seed=100010&season=summer', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await wait(7000);
  const found = [];
  const widths = [];
  for (let width = walk.from; width <= walk.to; width += walk.step) widths.push(width);
  if (widths[widths.length - 1] !== walk.to) widths.push(walk.to);
  for (const width of widths) {
    await page.setViewportSize({ width, height: walk.height });
    await wait(180);
    const arrangement = await page.evaluate(() => document.querySelector('.app-container').dataset.layout);
    const faults = await page.evaluate(measure);
    if (arrangement !== walk.name) faults.push(`the arrangement is "${arrangement}"`);
    const cut = await page.evaluate(() => {
      const place = document.querySelector('#topbar-region-btn .tb-select-value');
      return place ? place.scrollWidth - place.clientWidth : 0;
    });
    if (cut > 1) faults.push(`the name of the place is cut by ${cut} px`);
    if (faults.length) found.push(`${width} px: ${faults.join('; ')}`);
  }
  const title = `every width from ${walk.from} to ${walk.to} px`;
  lines.push(`${found.length ? 'FAIL ' : 'ok   '} ${walk.name.padEnd(17)} ${title}${found.length ? `\n        ${found.join('\n        ')}` : ''}`);
  found.forEach((fault) => problems.push(`${walk.name}, ${fault}`));
  await context.close();
}

console.log(lines.join('\n'));
console.log(problems.length ? `\n${problems.length} problems` : '\nno problems');
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
