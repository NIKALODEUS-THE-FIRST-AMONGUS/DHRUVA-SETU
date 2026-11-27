import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, buildOutline, buildPiece } from './SeaIceFloesVFX';

/**
 * Icebergs on the horizon, at the scale of the buoy (one unit is 128 mm).
 *
 * Three kinds stand around the scene:
 *   bergy bits  house-sized lumps a few tens of metres away;
 *   bergs       weathered, domed or tilted, a hundred to three hundred metres away;
 *   tabular     flat-topped pieces of an ice shelf, two dozen metres high, near the horizon.
 *
 * They are too heavy for these waves, so they stand still. The air between them and the lens (the
 * scene fog) does the rest: the far ones are pale and blue, the near ones crisp.
 */

const SNOW = [0.94, 0.96, 0.98];
const FIRN = [0.84, 0.91, 0.96];
const ICE = [0.6, 0.8, 0.9];
const OLD_ICE = [0.42, 0.7, 0.82];
const NOTCH = [0.24, 0.55, 0.66];

/** A flat-topped berg: a snow plateau over fluted cliffs, undercut at the waterline. */
function buildTabular(random) {
  const outline = buildOutline(random, 44, 0.3, 0.1);
  return buildPiece(
    random,
    outline,
    [
      [
        { scale: 0.3, y: 1.0, color: SNOW, rough: 0.035 },
        { scale: 0.62, y: 1.0, color: SNOW, rough: 0.04 },
        { scale: 0.9, y: 0.995, color: SNOW, rough: 0.03 },
        { scale: 0.985, y: 0.975, color: SNOW, rough: 0.012 },
      ],
      [
        { scale: 0.99, y: 0.975, color: FIRN, rough: 0.0 },
        { scale: 1.0, y: 0.7, color: FIRN, rough: 0.05, wobble: 0.025 },
        { scale: 0.985, y: 0.4, color: ICE, rough: 0.06, wobble: 0.03 },
        { scale: 1.0, y: 0.13, color: OLD_ICE, rough: 0.03 },
        { scale: 0.972, y: 0.035, color: NOTCH, rough: 0.0 },
        { scale: 1.0, y: -0.02, color: NOTCH, rough: 0.0 },
      ],
    ],
    { top: { y: 1.0, color: SNOW } },
  );
}

/**
 * One block of ice: an uneven plate with fluted sides, its top fallen in at the rim.
 * A weathered berg is a few of these, of different heights, leaning against each other.
 */
function buildBlock(random) {
  const outline = buildOutline(random, 18, 0.42, 0.16);
  return buildPiece(
    random,
    outline,
    [
      [
        { scale: 0.36, y: 1.0, color: SNOW, rough: 0.07, wobble: 0.2, twist: 0.5 },
        { scale: 0.7, y: 0.97, color: SNOW, rough: 0.09, wobble: 0.14, twist: 0.3 },
        { scale: 0.92, y: 0.88, color: SNOW, rough: 0.07, wobble: 0.08 },
      ],
      [
        { scale: 0.93, y: 0.88, color: FIRN, rough: 0.0 },
        { scale: 1.0, y: 0.58, color: FIRN, rough: 0.08, wobble: 0.07 },
        { scale: 0.97, y: 0.3, color: ICE, rough: 0.07, wobble: 0.07 },
        { scale: 1.0, y: 0.1, color: OLD_ICE, rough: 0.03, wobble: 0.03 },
        { scale: 0.96, y: 0.03, color: NOTCH, rough: 0.0 },
        { scale: 1.0, y: -0.02, color: NOTCH, rough: 0.0 },
      ],
    ],
    { top: { y: 1.02, color: SNOW } },
  );
}

/** A weathered berg, one unit wide and one unit high: two to four blocks, each with its own lean. */
function buildWeathered(random, peak) {
  const count = 2 + Math.floor(random() * 2.6);
  const placer = new THREE.Object3D();
  const blocks = [];
  for (let i = 0; i < count; i++) {
    const block = buildBlock(random);
    const position = block.attributes.position;
    // The first block is the body of the berg; the others stand against it, lower or higher.
    const size = i === 0 ? 0.72 : 0.3 + random() * 0.34;
    const height = i === 0 ? 0.55 + 0.3 * (1 - peak) : 0.4 + random() * 0.6 * (0.5 + peak);
    const leanX = (random() - 0.5) * (0.5 + peak * 0.7);
    const leanZ = (random() - 0.5) * (0.5 + peak * 0.7);
    for (let v = 0; v < position.count; v++) {
      const y = position.getY(v);
      if (y > 0.2) {
        // A lean: the top plane tips, as on a berg that has rolled.
        position.setY(v, Math.max(0.14, y * (1 + leanX * position.getX(v) + leanZ * position.getZ(v))));
      }
    }
    const angle = random() * Math.PI * 2;
    const away = i === 0 ? 0 : 0.34 + random() * 0.28;
    placer.position.set(Math.cos(angle) * away, 0, Math.sin(angle) * away);
    placer.rotation.set(0, random() * Math.PI * 2, 0);
    placer.scale.set(size, Math.min(1, height), size * (0.7 + random() * 0.5));
    placer.updateMatrix();
    block.applyMatrix4(placer.matrix);
    blocks.push(block);
  }
  const geometry = mergeGeometries(blocks, false);
  blocks.forEach((block) => block.dispose());
  geometry.computeVertexNormals();
  return geometry;
}

export function createPolarGlaciers(seed = 68) {
  const group = new THREE.Group();
  group.name = 'icebergs';
  const random = mulberry32(seed * 131 + 7);

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0,
    flatShading: true,
    envMapIntensity: 0.9,
  });

  // Every berg keeps its own shape and place; what is drawn is all of them welded into one mesh,
  // so the whole horizon costs the processor a single call.
  const bergs = [];
  const place = (geometry, distance, angle, width, depth, height) => {
    bergs.push({ geometry, angle, distance, turn: random() * Math.PI * 2, width, depth, height });
  };

  // Angles are spread around the compass with some play, so no two bergs hide each other for long.
  const sector = (index, count) => ((index + random() * 0.7) / count) * Math.PI * 2;

  for (let i = 0; i < 6; i++) {
    const radius = 22 + random() * 46;
    place(buildWeathered(random, random()), 240 + random() * 620, sector(i, 6), radius, radius * (0.6 + random() * 0.5), 12 + random() * 26);
  }
  for (let i = 0; i < 4; i++) {
    const radius = 140 + random() * 190;
    place(buildWeathered(random, random()), 1150 + random() * 1050, sector(i, 4) + 0.5, radius, radius * (0.55 + random() * 0.4), 70 + random() * 95);
  }
  for (let i = 0; i < 3; i++) {
    const radius = 480 + random() * 420;
    place(buildTabular(random), 2500 + random() * 800, sector(i, 3) + 1.3, radius, radius * (0.45 + random() * 0.3), 125 + random() * 60);
  }

  const horizon = new THREE.Mesh(new THREE.BufferGeometry(), material);
  horizon.name = 'icebergs_all';
  horizon.frustumCulled = false;
  horizon.matrixAutoUpdate = false;
  group.add(horizon);

  const placer = new THREE.Object3D();
  function weld(scale) {
    const pieces = bergs.map((berg) => {
      const distance = berg.distance * scale;
      placer.position.set(Math.cos(berg.angle) * distance, 0, Math.sin(berg.angle) * distance);
      placer.rotation.set(0, berg.turn, 0);
      placer.scale.set(berg.width, berg.height, berg.depth);
      placer.updateMatrix();
      return berg.geometry.clone().applyMatrix4(placer.matrix);
    });
    const welded = mergeGeometries(pieces, false);
    pieces.forEach((piece) => piece.dispose());
    horizon.geometry.dispose();
    horizon.geometry = welded;
  }
  let weldedScale = 1;
  weld(weldedScale);

  group.setDistanceScale = (scale = 1.0) => {
    const bounded = THREE.MathUtils.clamp(scale, 0.6, 1.4);
    if (Math.abs(bounded - weldedScale) < 0.001) return;
    weldedScale = bounded;
    weld(bounded);
  };

  group.dispose = () => {
    bergs.forEach((berg) => berg.geometry.dispose());
    horizon.geometry.dispose();
    material.dispose();
  };

  return group;
}
