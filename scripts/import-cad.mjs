// Brings the project's own CAD into the simulator, so that what is drawn is what was designed.
//
//   node scripts/import-cad.mjs --h2 <DHRUVA-H2_print_pack> --w1 <DHRUVA-H3R_print_pack> --board <DHRUVA-C1_revC.kicad_pcb>
//
// It reads, and never changes:
//   - the print pack of hull DHRUVA-H2.3 (STL, millimetres, the hull's own frame: z upward from the
//     underside of the keel plate);
//   - the print pack of the winch module W1, which is drawn in the frame of hull H3. The same winch
//     stands 90 mm higher in hull H2, whose keel can is 170 mm tall instead of 80;
//   - the routed board file of carrier DHRUVA-C1 Rev C (KiCad).
//
// It writes two modules that are kept in the repository, so that a build needs none of those files:
//   src/components/3d/cad/h2Parts.js      the printed parts as welded meshes, 16 bits to a coordinate
//   src/components/3d/cad/carrierRevC.js  every part on the front of the carrier, with its place
//
// The two pictures of the board beside them (carrier_top.png, carrier_bottom.png) are KiCad's own
// renders, cut to the outline of the board; they are made by hand in KiCad and are not written here.
import fs from 'node:fs';
import path from 'node:path';

function argument(name) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0 || !process.argv[index + 1]) {
    console.error(`Missing --${name}. See the top of scripts/import-cad.mjs.`);
    process.exit(1);
  }
  return process.argv[index + 1];
}

const h2Folder = argument('h2');
const w1Folder = argument('w1');
const boardFile = argument('board');
const outFolder = path.resolve('src', 'components', '3d', 'cad');
fs.mkdirSync(outFolder, { recursive: true });

// ── Printed parts ────────────────────────────────────────────────────────────────────────────────
const H3_TO_H2 = 90; // millimetres: the keel can of H2 is that much taller than the one of H3
const PARTS = [
  { key: 'keel_can', folder: h2Folder, file: 'H2-01_keel_can_x1.stl', lift: 0, skin: true },
  { key: 'cone_belt_quadrant', folder: h2Folder, file: 'H2-02_cone_belt_quadrant_x4.stl', lift: 0, skin: true },
  { key: 'lid_quadrant', folder: h2Folder, file: 'H2-03_lid_quadrant_x4.stl', lift: 0, skin: true },
  { key: 'deck_plate', folder: h2Folder, file: 'H2-04_deck_plate_x1.stl', lift: 0 },
  { key: 'cradle_tube', folder: h2Folder, file: 'H2-05_cradle_tube_x1.stl', lift: 0 },
  { key: 'blade_tray', folder: h2Folder, file: 'H2-08_blade_tray_x1.stl', lift: 0 },
  { key: 'winch_base', folder: w1Folder, file: 'W1-01_winch_base_x1.stl', lift: H3_TO_H2 },
  { key: 'winch_hood', folder: w1Folder, file: 'W1-02_winch_hood_x1.stl', lift: H3_TO_H2 },
  { key: 'winch_frame', folder: w1Folder, file: 'W1-03_winch_frame_x1.stl', lift: H3_TO_H2 },
  { key: 'winch_drum', folder: w1Folder, file: 'W1-04_drum_x1.stl', lift: H3_TO_H2 },
];

/** Corner points of every triangle of an STL file, binary or text, as one flat list of numbers. */
function readStl(file) {
  const data = fs.readFileSync(file);
  const head = data.subarray(0, 400).toString('latin1');
  if (head.startsWith('solid') && head.includes('facet')) {
    const numbers = [];
    for (const match of data.toString('latin1').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
      numbers.push(Number(match[1]), Number(match[2]), Number(match[3]));
    }
    return Float64Array.from(numbers);
  }
  const count = data.readUInt32LE(80);
  const corners = new Float64Array(count * 9);
  for (let triangle = 0; triangle < count; triangle += 1) {
    const offset = 84 + triangle * 50 + 12; // twelve bytes of normal come first
    for (let value = 0; value < 9; value += 1) {
      corners[triangle * 9 + value] = data.readFloatLE(offset + value * 4);
    }
  }
  return corners;
}

/** Corners that fall on the same point become one: an indexed mesh, without triangles of no area. */
function weld(corners, lift) {
  const seen = new Map();
  const points = [];
  const indices = [];
  const indexOf = (x, y, z) => {
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let index = seen.get(key);
    if (index === undefined) {
      index = points.length / 3;
      seen.set(key, index);
      points.push(x, y, z);
    }
    return index;
  };
  for (let corner = 0; corner < corners.length; corner += 9) {
    const a = indexOf(corners[corner], corners[corner + 1], corners[corner + 2] + lift);
    const b = indexOf(corners[corner + 3], corners[corner + 4], corners[corner + 5] + lift);
    const c = indexOf(corners[corner + 6], corners[corner + 7], corners[corner + 8] + lift);
    if (a !== b && b !== c && c !== a) indices.push(a, b, c);
  }
  return { points, indices };
}

// The outside of the closed hull, as radius against height: keel plate, can, cone, belt, the step in
// to the lid, the lid cone and its flat top. A triangle whose three corners lie on this line is skin:
// it gets the white topcoat. Every other face of a shell part is inside the hull and stays bare print.
const SKIN = [[0, 0], [104, 0], [110, 6], [110, 170], [160, 277.23], [160, 338.23], [146, 338.23], [60, 428.23], [0, 428.23]];
const SKIN_TOLERANCE = 1.2;

function distanceToSkin(radius, height) {
  let nearest = Infinity;
  for (let index = 0; index + 1 < SKIN.length; index += 1) {
    const [r0, z0] = SKIN[index];
    const [r1, z1] = SKIN[index + 1];
    const along = Math.max(0, Math.min(1, ((radius - r0) * (r1 - r0) + (height - z0) * (z1 - z0)) / ((r1 - r0) ** 2 + (z1 - z0) ** 2)));
    nearest = Math.min(nearest, Math.hypot(radius - (r0 + along * (r1 - r0)), height - (z0 + along * (z1 - z0))));
  }
  return nearest;
}

/** Puts the triangles of the skin first and returns how many they are. */
function skinFirst(mesh) {
  const onSkin = (index) => distanceToSkin(Math.hypot(mesh.points[index * 3], mesh.points[index * 3 + 1]), mesh.points[index * 3 + 2]) < SKIN_TOLERANCE;
  const skin = [];
  const rest = [];
  for (let corner = 0; corner < mesh.indices.length; corner += 3) {
    const triangle = mesh.indices.slice(corner, corner + 3);
    (triangle.every(onSkin) ? skin : rest).push(...triangle);
  }
  mesh.indices = [...skin, ...rest];
  return skin.length / 3;
}

function pack(mesh) {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < mesh.points.length; index += 1) {
    const axis = index % 3;
    low[axis] = Math.min(low[axis], mesh.points[index]);
    high[axis] = Math.max(high[axis], mesh.points[index]);
  }
  const size = high.map((value, axis) => value - low[axis]);
  const count = mesh.points.length / 3;
  if (count > 65535) throw new Error('More than 65535 points in one part: split it.');
  const quantised = new Uint16Array(mesh.points.length);
  for (let index = 0; index < mesh.points.length; index += 1) {
    const axis = index % 3;
    quantised[index] = size[axis] > 0 ? Math.round(((mesh.points[index] - low[axis]) / size[axis]) * 65535) : 0;
  }
  const indices = Uint16Array.from(mesh.indices);
  return {
    min: low.map((value) => Number(value.toFixed(3))),
    size: size.map((value) => Number(value.toFixed(3))),
    points: count,
    triangles: indices.length / 3,
    positions: Buffer.from(quantised.buffer).toString('base64'),
    indices: Buffer.from(indices.buffer).toString('base64'),
  };
}

const stamp = new Date().toISOString().slice(0, 10);
let partsModule = `// Written by scripts/import-cad.mjs on ${stamp}. Do not edit: run the script again instead.\n`;
partsModule += '//\n';
partsModule += '// The printed parts of hull DHRUVA-H2.3 and of winch W1, from their print packs. Millimetres, in the\n';
partsModule += '// frame of the hull: z upward from the underside of the keel plate. Each coordinate is stored in\n';
partsModule += '// 16 bits across the extent of its part, which is finer than five thousandths of a millimetre.\n';
partsModule += '// `skin` counts the triangles, listed first, that lie on the outside of the closed hull.\n';
partsModule += 'export const CAD_PARTS = {\n';
for (const part of PARTS) {
  const source = path.join(part.folder, part.file);
  const mesh = weld(readStl(source), part.lift);
  const skin = part.skin ? skinFirst(mesh) : 0;
  const packed = pack(mesh);
  console.log(`${part.key.padEnd(20)} ${String(packed.triangles).padStart(6)} triangles ${String(packed.points).padStart(6)} points  from ${part.file}${part.lift ? `, lifted ${part.lift} mm` : ''}${part.skin ? `, ${skin} of skin` : ''}`);
  partsModule += `  ${part.key}: {\n`;
  partsModule += `    source: ${JSON.stringify(part.file)},\n`;
  partsModule += `    min: ${JSON.stringify(packed.min)},\n`;
  partsModule += `    size: ${JSON.stringify(packed.size)},\n`;
  partsModule += `    points: ${packed.points},\n`;
  partsModule += `    triangles: ${packed.triangles},\n`;
  partsModule += `    skin: ${skin},\n`;
  partsModule += `    positions: '${packed.positions}',\n`;
  partsModule += `    indices: '${packed.indices}',\n`;
  partsModule += '  },\n';
}
partsModule += '};\n';
fs.writeFileSync(path.join(outFolder, 'h2Parts.js'), partsModule);

// ── Carrier board ────────────────────────────────────────────────────────────────────────────────
/** A KiCad file is nested lists; this reads one into arrays of strings and arrays. */
function readLists(text) {
  const stack = [[]];
  let position = 0;
  while (position < text.length) {
    const character = text[position];
    if (character === '(') {
      const list = [];
      stack[stack.length - 1].push(list);
      stack.push(list);
      position += 1;
    } else if (character === ')') {
      stack.pop();
      position += 1;
    } else if (character === '"') {
      let end = position + 1;
      let value = '';
      while (text[end] !== '"') {
        if (text[end] === '\\') end += 1;
        value += text[end];
        end += 1;
      }
      stack[stack.length - 1].push(value);
      position = end + 1;
    } else if (/\s/.test(character)) {
      position += 1;
    } else {
      let end = position;
      while (end < text.length && !/[\s()]/.test(text[end])) end += 1;
      stack[stack.length - 1].push(text.slice(position, end));
      position = end;
    }
  }
  return stack[0][0];
}

const all = (node, name) => node.filter((child) => Array.isArray(child) && child[0] === name);
const one = (node, name) => all(node, name)[0];

/** What a footprint is, for drawing it: decided by the name of its footprint. */
function kindOf(footprint) {
  const rules = [
    [/^HDR-TH_\d+P-P2\.54-V-F/, 'socket'],
    [/^HDR-TH_\d+P-P2\.54-V-M/, 'pin_header'],
    [/^CONN-TH_.*PH-K-S|JST_PH_S\dB-PH-K.*Horizontal/, 'jst_ph_side'],
    [/^CONN-TH_S\dB-XH-A/, 'jst_xh_side'],
    [/JST_PH_B\dB-PH-K.*Vertical/, 'jst_ph_upright'],
    [/JST_XH_B\dB-XH-A.*Vertical/, 'jst_xh_upright'],
    [/XT60/, 'xt60'],
    [/^Fuse_ATO/, 'blade_fuse'],
    [/^CP_Elec/, 'electrolytic'],
    [/^IND-SMD_L7/, 'inductor'],
    [/^MountingHole/, 'hole'],
    [/^TEST-TH/, 'test_point'],
    [/^LED/, 'led'],
  ];
  for (const [pattern, kind] of rules) {
    if (pattern.test(footprint)) return kind;
  }
  return 'chip';
}

const board = readLists(fs.readFileSync(boardFile, 'utf8'));
const edge = [];
for (const kind of ['gr_line', 'gr_arc', 'gr_rect']) {
  for (const item of all(board, kind)) {
    if (one(item, 'layer')[1] !== 'Edge.Cuts') continue;
    for (const key of ['start', 'end']) {
      const point = one(item, key);
      if (point) edge.push([Number(point[1]), Number(point[2])]);
    }
  }
}
const originX = Math.min(...edge.map((point) => point[0]));
const originY = Math.min(...edge.map((point) => point[1]));
const boardWidth = Math.max(...edge.map((point) => point[0])) - originX;
const boardHeight = Math.max(...edge.map((point) => point[1])) - originY;

const rounded = (value) => Number(value.toFixed(3));
const carrierParts = [];
for (const footprint of all(board, 'footprint')) {
  if (one(footprint, 'layer')[1] !== 'F.Cu') continue; // the back carries only resistors and capacitors
  const at = one(footprint, 'at');
  const x = Number(at[1]);
  const y = Number(at[2]);
  const turn = (Number(at[3] || 0) * Math.PI) / 180;
  // A point of the footprint on the board. KiCad measures y downward and turns anticlockwise.
  const place = (px, py) => [
    x + px * Math.cos(turn) + py * Math.sin(turn) - originX,
    y - px * Math.sin(turn) + py * Math.cos(turn) - originY,
  ];
  const properties = Object.fromEntries(all(footprint, 'property').map((property) => [property[1], property[2]]));

  // The outline of the body: from the fabrication layer, else the courtyard.
  const outline = { Fab: [], CrtYd: [] };
  for (const kind of ['fp_line', 'fp_rect', 'fp_circle', 'fp_poly']) {
    for (const item of all(footprint, kind)) {
      const layer = one(item, 'layer')[1];
      const group = layer.endsWith('.Fab') ? 'Fab' : layer.endsWith('.CrtYd') ? 'CrtYd' : null;
      if (!group) continue;
      if (kind === 'fp_circle') {
        const centre = one(item, 'center');
        const end = one(item, 'end');
        const radius = Math.hypot(Number(end[1]) - Number(centre[1]), Number(end[2]) - Number(centre[2]));
        outline[group].push([Number(centre[1]) - radius, Number(centre[2]) - radius], [Number(centre[1]) + radius, Number(centre[2]) + radius]);
      } else if (kind === 'fp_poly') {
        for (const point of all(one(item, 'pts'), 'xy')) outline[group].push([Number(point[1]), Number(point[2])]);
      } else {
        for (const key of ['start', 'end']) {
          const point = one(item, key);
          if (point) outline[group].push([Number(point[1]), Number(point[2])]);
        }
      }
    }
  }
  const pads = all(footprint, 'pad').map((pad) => {
    const padAt = one(pad, 'at');
    return place(Number(padAt[1]), Number(padAt[2]));
  });
  const points = (outline.Fab.length ? outline.Fab : outline.CrtYd).map(([px, py]) => place(px, py));
  const span = (list, axis) => [Math.min(...list.map((point) => point[axis])), Math.max(...list.map((point) => point[axis]))];
  const body = points.length ? [...span(points, 0), ...span(points, 1)] : null;
  const pins = pads.length ? [...span(pads, 0), ...span(pads, 1)] : null;

  carrierParts.push({
    ref: properties.Reference,
    value: properties.Value,
    kind: kindOf(footprint[1].split(':').pop()),
    // Extent on the board, millimetres from its upper left corner with y downward: left, right, top, bottom.
    body: body ? body.map(rounded) : null,
    pins: pins ? pins.map(rounded) : null,
    pinCount: pads.length,
  });
}
carrierParts.sort((a, b) => a.ref.localeCompare(b.ref, 'en', { numeric: true }));

let carrierModule = `// Written by scripts/import-cad.mjs on ${stamp}. Do not edit: run the script again instead.\n`;
carrierModule += '//\n';
carrierModule += `// Carrier DHRUVA-C1 Rev C as routed (${path.basename(boardFile)}): the outline, and every part on its\n`;
carrierModule += '// front with the extent of its body and of its pins. Millimetres from the upper left corner of the\n';
carrierModule += '// board as KiCad shows it, x to the right and y downward.\n';
carrierModule += `export const CARRIER = {\n  width: ${rounded(boardWidth)},\n  height: ${rounded(boardHeight)},\n  thickness: 1.6,\n  parts: [\n`;
for (const part of carrierParts) {
  carrierModule += `    ${JSON.stringify(part)},\n`;
}
carrierModule += '  ],\n};\n';
fs.writeFileSync(path.join(outFolder, 'carrierRevC.js'), carrierModule);
console.log(`carrier ${boardWidth} x ${boardHeight} mm, ${carrierParts.length} parts on the front`);
