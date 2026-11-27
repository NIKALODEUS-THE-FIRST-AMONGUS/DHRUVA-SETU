import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAD_PARTS } from './h2Parts';

/**
 * The printed parts of the project as geometry of the scene.
 *
 * The parts come from the print packs (see scripts/import-cad.mjs) in millimetres, in the frame of the
 * hull: x and y across, z upward from the underside of the keel plate. The scene is in units of 128 mm
 * with y upward, so a point (x, y, z) of the model stands at (x, z - waterline, -y) / 128.
 */
export const MM = 1 / 128;

// Faces that meet at less than this angle are shaded as one smooth surface; sharper edges stay sharp.
const CREASE = THREE.MathUtils.degToRad(34);

function bytesOf(base64) {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index);
  return bytes;
}

const built = new Map();

/**
 * One printed part, placed for a hull whose waterline is `waterlineMm` above the keel plate.
 * The triangles of the outer skin come first; `geometry.userData.skinVertices` says how many
 * vertices they take, so a part can wear paint outside and bare print inside.
 */
export function cadGeometry(key, waterlineMm) {
  const cacheKey = `${key}@${waterlineMm}`;
  if (built.has(cacheKey)) return built.get(cacheKey);

  const part = CAD_PARTS[key];
  if (!part) throw new Error(`No printed part called "${key}"`);

  const quantised = new Uint16Array(bytesOf(part.positions).buffer);
  const positions = new Float32Array(quantised.length);
  for (let index = 0; index < quantised.length; index += 3) {
    const x = part.min[0] + (quantised[index] / 65535) * part.size[0];
    const y = part.min[1] + (quantised[index + 1] / 65535) * part.size[1];
    const z = part.min[2] + (quantised[index + 2] / 65535) * part.size[2];
    positions[index] = x * MM;
    positions[index + 1] = (z - waterlineMm) * MM;
    positions[index + 2] = -y * MM;
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  indexed.setIndex(new THREE.BufferAttribute(new Uint16Array(bytesOf(part.indices).buffer), 1));

  const geometry = toCreasedNormals(indexed, CREASE);
  indexed.dispose();
  geometry.userData.skinVertices = (part.skin || 0) * 3;
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  built.set(cacheKey, geometry);
  return geometry;
}

/** Gives a shell part two materials: `outside` on its skin, `inside` on everything else. */
export function skinned(geometry) {
  const skin = geometry.userData.skinVertices || 0;
  const total = geometry.attributes.position.count;
  if (geometry.groups.length === 0) {
    geometry.addGroup(0, skin, 0);
    geometry.addGroup(skin, total - skin, 1);
  }
  return geometry;
}
