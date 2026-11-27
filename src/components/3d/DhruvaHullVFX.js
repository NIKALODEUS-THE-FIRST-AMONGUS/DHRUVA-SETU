import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cadGeometry, skinned, MM } from './cad/cadGeometry';

/**
 * Hull DHRUVA-H2.3 with winch W1, as designed.
 *
 * Every printed part is the mesh of its own print file (scripts/import-cad.mjs brings them in): keel
 * can, the four quadrants of cone and belt, the four quadrants of the lid, deck plate, cradle tube,
 * and the base, frame, drum and hood of the winch. Nothing printed is redrawn here by hand.
 *
 * What this file adds is the hardware that is bought or cut, at the places the model gives it:
 *   - twelve M4 screws of the lid on r 153, eight screws of the deck on r 133;
 *   - the test valve and the membrane vent, both on the flat top of the lid;
 *   - the ring keel (steel, Ø200 × Ø100 × 16) on four M8 rods at 0°, 90°, 180° and 270°, r 75;
 *   - four cells standing in the keel can between the rods, and the second battery in the cone bay;
 *   - the gear motor and the line on the drum;
 *   - 40 mm more cradle tube, which this winch needs on this hull (project file, §11.1).
 *
 * Sizes are millimetres in the frame of the model: x and y across, z upward from the underside of the
 * keel plate. The hull floats with the sea 262 mm up its side (printed in ASA, seawater, §12.13).
 * There is no mast and no solar panel: the build for cold water carries neither.
 */
export { MM };
export const WATERLINE_MM = 262;
export const level = (zMm) => (zMm - WATERLINE_MM) * MM;

/** A point of the model as a point of the scene (y upward, the waterline at zero). */
export const at = (x, y, z, target = new THREE.Vector3()) => target.set(x * MM, level(z), -y * MM);

// Radius of the hull where the sea meets it, in scene units: on the 25° cone, 15 mm under the belt.
export const WATERLINE_RADIUS = (110 + ((WATERLINE_MM - 170) / 107.23) * 50) * MM;

// Heights of the model
const Z_DECK_TOP = 282.23;
const Z_LID_FOOT = 338.23;
const Z_LID_TOP = 428.23;
const Z_LID_CEILING = 424.23;
const Z_TUBE_TOP = 282.23;
const TUBE_EXTENSION = 40;
const Z_WINCH_PLATE = 327.23;
const Z_RING_TOP = -384;
const Z_RING_FOOT = -400;
const R_RODS = 75;
// The drum of the winch turns about a line along x through this point.
const DRUM_AXIS = { y: -19, z: 359.23 };
const DRUM_CORE = 15;
const DRUM_HALF_WIDTH = 7;

/**
 * Revolve a profile round the axis of the hull.
 * `faces` is a list of faces; each face is a list of [radius, height] points in millimetres. Points
 * inside a face are shaded as one smooth surface, and the edge between two faces stays sharp.
 * Walk the outline anticlockwise (underside outward, wall upward, top inward) for a skin that faces out.
 * Heights are measured from `datumMm`: the waterline for the hull, zero for a part with its own origin.
 */
export function revolve(faces, segments = 72, phiStart = 0, phiLength = Math.PI * 2, datumMm = WATERLINE_MM) {
  const pieces = faces.map((face) => {
    const points = face.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.0005) * MM, (z - datumMm) * MM));
    return new THREE.LatheGeometry(points, segments, phiStart, phiLength);
  });
  const merged = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces, false);
  if (pieces.length > 1) pieces.forEach((piece) => piece.dispose());
  return merged;
}

/**
 * Fold the meshes under a group into one mesh for each material and part.
 * A hull drawn as fifty separate pieces costs the processor fifty conversations with the graphics
 * chip every frame; the same hull as ten pieces looks identical and costs a fifth.
 * Meshes marked `userData.keep` (those the scene moves or names on their own) are left alone.
 */
export function consolidate(group) {
  group.updateMatrixWorld(true);
  const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const batches = new Map();
  const used = [];
  group.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh || object.userData.keep) return;
    const key = `${object.material.uuid}|${object.userData.partId || ''}`;
    if (!batches.has(key)) batches.set(key, { material: object.material, partId: object.userData.partId, name: object.name, pieces: [] });
    const piece = object.geometry.clone();
    piece.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toGroup, object.matrixWorld));
    batches.get(key).pieces.push(piece);
    used.push(object);
  });
  used.forEach((object) => {
    object.parent.remove(object);
    object.geometry.dispose();
  });
  // Holders that are now empty would only be walked through for nothing.
  const empty = [];
  group.traverse((object) => {
    if (object !== group && object.isGroup && object.children.length === 0) empty.push(object);
  });
  empty.forEach((object) => object.parent && object.parent.remove(object));

  const merged = [];
  batches.forEach((batch) => {
    const geometry = batch.pieces.length === 1 ? batch.pieces[0] : mergeGeometries(batch.pieces, false);
    if (batch.pieces.length > 1) batch.pieces.forEach((piece) => piece.dispose());
    const mesh = new THREE.Mesh(geometry, batch.material);
    mesh.name = batch.name || '';
    if (batch.partId) mesh.userData.partId = batch.partId;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    merged.push(mesh);
  });
  return merged;
}

function solid(geometry, material, partId) {
  const mesh = new THREE.Mesh(geometry, material);
  if (partId) mesh.userData.partId = partId;
  return mesh;
}

/** A cylinder standing upright between two heights, at a place of the model. */
function post(radius, zFrom, zTo, material, partId, sides = 20, x = 0, y = 0) {
  const mesh = solid(new THREE.CylinderGeometry(radius * MM, radius * MM, (zTo - zFrom) * MM, sides), material, partId);
  at(x, y, (zFrom + zTo) / 2, mesh.position);
  return mesh;
}

/** A box given by its centre and its sizes along x, y and z of the model. */
function block(sizeX, sizeY, sizeZ, x, y, z, material, partId) {
  const mesh = solid(new THREE.BoxGeometry(sizeX * MM, sizeZ * MM, sizeY * MM), material, partId);
  at(x, y, z, mesh.position);
  return mesh;
}

/** A printed part from its print file. */
function printed(key, material, partId) {
  const mesh = solid(cadGeometry(key, WATERLINE_MM), material, partId);
  mesh.name = key;
  mesh.userData.keep = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** A part printed as one quadrant and used four times round the hull, paint outside and bare print inside. */
function quadrants(key, outside, inside, partId) {
  const mesh = new THREE.InstancedMesh(skinned(cadGeometry(key, WATERLINE_MM)), [outside, inside], 4);
  const turn = new THREE.Matrix4();
  for (let quarter = 0; quarter < 4; quarter += 1) {
    mesh.setMatrixAt(quarter, turn.makeRotationY((quarter * Math.PI) / 2));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.name = key;
  mesh.userData.partId = partId;
  // The four quadrants reach round the whole hull, whatever the bounds of the one that is stored.
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export function buildDhruvaHull() {
  // ── Materials. One set for each part of the registry: the inspector lights and dims them by part.
  const topcoat = () => new THREE.MeshStandardMaterial({ color: 0xe9ecea, roughness: 0.4, metalness: 0.0 });
  const barePrint = () => new THREE.MeshStandardMaterial({ color: 0xc9cecb, roughness: 0.74, metalness: 0.0 });
  const steel = () => new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.32, metalness: 0.9 });
  const blackPlastic = () => new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.7, metalness: 0.0 });

  const hullPaint = topcoat();
  const hullPrint = barePrint();
  const lidPaint = topcoat();
  const lidPrint = barePrint();
  const lidSteel = steel();
  const lidBrass = new THREE.MeshStandardMaterial({ color: 0xb08d47, roughness: 0.35, metalness: 0.9 });
  const lidRubber = blackPlastic();
  const deckSheet = new THREE.MeshStandardMaterial({ color: 0xbfc5c6, roughness: 0.5, metalness: 0.0 });
  const deckSteel = steel();
  const tubePrint = new THREE.MeshStandardMaterial({ color: 0x8e979c, roughness: 0.7, metalness: 0.0 });
  const winchPrint = new THREE.MeshStandardMaterial({ color: 0xd6d9d7, roughness: 0.62, metalness: 0.0 });
  const hoodPrint = new THREE.MeshStandardMaterial({ color: 0xdfe2e0, roughness: 0.55, metalness: 0.0 });
  const drumPrint = new THREE.MeshStandardMaterial({ color: 0xe9a23b, roughness: 0.6, metalness: 0.0 });
  const lineBraid = new THREE.MeshStandardMaterial({ color: 0xf2efe2, roughness: 0.9, metalness: 0.0 });
  const motorMetal = new THREE.MeshStandardMaterial({ color: 0x9aa1a7, roughness: 0.38, metalness: 0.85 });
  const motorDark = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.55, metalness: 0.4 });
  const keelSteel = new THREE.MeshStandardMaterial({ color: 0x6c7379, roughness: 0.5, metalness: 0.75 });
  const rodSteel = steel();
  const cellWrap = new THREE.MeshStandardMaterial({ color: 0x2f6fb3, roughness: 0.45, metalness: 0.0 });
  const cellCap = new THREE.MeshStandardMaterial({ color: 0xc6cbd0, roughness: 0.3, metalness: 0.9 });
  const packWrap = new THREE.MeshStandardMaterial({ color: 0x3d5a73, roughness: 0.55, metalness: 0.0 });
  const packLabel = new THREE.MeshStandardMaterial({ color: 0xd9b23c, roughness: 0.6, metalness: 0.0 });
  const antennaBoard = new THREE.MeshStandardMaterial({ color: 0x1d5c3a, roughness: 0.55, metalness: 0.0 });
  const antennaPatch = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.5, metalness: 0.0 });
  const antennaFoil = new THREE.MeshStandardMaterial({ color: 0xb98a3a, roughness: 0.4, metalness: 0.7 });

  // ── Shell: keel can and the four quadrants of cone and belt, bonded and painted.
  const shell = new THREE.Group();
  shell.name = 'hull_shell';
  const keelCan = solid(skinned(cadGeometry('keel_can', WATERLINE_MM)), [hullPaint, hullPrint], 'hull');
  keelCan.name = 'keel_can';
  keelCan.userData.keep = true;
  keelCan.matrixAutoUpdate = false;
  shell.add(keelCan, quadrants('cone_belt_quadrant', hullPaint, hullPrint, 'hull'));

  // ── Cradle tube, bonded into the keel plate: open below, closed above by the winch (an air bell).
  const tubeGroup = new THREE.Group();
  tubeGroup.name = 'cradle_tube';
  tubeGroup.add(printed('cradle_tube', tubePrint, 'cradle_tube'));
  const extension = solid(
    revolve([
      [[33, Z_TUBE_TOP], [33, Z_TUBE_TOP + TUBE_EXTENSION]],
      [[33, Z_TUBE_TOP + TUBE_EXTENSION], [36, Z_TUBE_TOP + TUBE_EXTENSION]],
      [[36, Z_TUBE_TOP + TUBE_EXTENSION], [36, Z_TUBE_TOP]],
    ], 48),
    tubePrint,
    'cradle_tube',
  );
  // The added length is a thin shell: it is seen from inside the bore as well as from outside.
  tubePrint.side = THREE.DoubleSide;
  tubeGroup.add(extension);
  shell.add(tubeGroup);

  // ── Batteries. Rail A: four cells standing round the tube in the keel can, between the rod bosses,
  // the lowest and warmest place on board. Rail B: its bay in the cone bay, opposite the carrier.
  const railA = new THREE.Group();
  railA.name = 'rail_a';
  for (let index = 0; index < 4; index += 1) {
    const bearing = Math.PI / 4 + (index * Math.PI) / 2;
    const x = Math.cos(bearing) * 72;
    const y = Math.sin(bearing) * 72;
    railA.add(post(16, 10, 77, cellWrap, 'rail_a', 20, x, y));
    railA.add(post(15.2, 77, 80, cellCap, 'rail_a', 20, x, y));
  }
  consolidate(railA);
  shell.add(railA);

  const railB = new THREE.Group();
  railB.name = 'rail_b';
  railB.add(block(20, 65, 65, -68, 0, 217.5, packWrap, 'rail_b'));
  railB.add(block(0.6, 44, 30, -57.7, 0, 217.5, packLabel, 'rail_b'));
  consolidate(railB);
  shell.add(railB);

  // ── Lid: four quadrants, twelve M4 screws outboard of the O-ring, valve and vent on the flat top.
  const lidGroup = new THREE.Group();
  lidGroup.name = 'hull_lid';
  lidGroup.add(quadrants('lid_quadrant', lidPaint, lidPrint, 'lid'));

  const screwGeometry = new THREE.CylinderGeometry(3.8 * MM, 3.8 * MM, 2.2 * MM, 12);
  const lidScrews = new THREE.InstancedMesh(screwGeometry, lidSteel, 12);
  lidScrews.userData.partId = 'lid';
  const placer = new THREE.Object3D();
  for (let index = 0; index < 12; index += 1) {
    const bearing = ((index + 0.5) / 12) * Math.PI * 2;
    at(Math.cos(bearing) * 153, Math.sin(bearing) * 153, Z_LID_FOOT + 1.1, placer.position);
    placer.updateMatrix();
    lidScrews.setMatrixAt(index, placer.matrix);
  }
  lidScrews.instanceMatrix.needsUpdate = true;
  lidScrews.frustumCulled = false;
  lidGroup.add(lidScrews);

  // The fittings stand on the flat top only: a bulkhead fitting seals on a flat face.
  const fittings = new THREE.Group();
  fittings.add(post(3.9, Z_LID_TOP, Z_LID_TOP + 13, lidBrass, 'lid', 12, 0, 36));
  fittings.add(post(6.5, Z_LID_TOP, Z_LID_TOP + 3, lidBrass, 'lid', 6, 0, 36));
  fittings.add(post(4.6, Z_LID_TOP + 11.5, Z_LID_TOP + 18.5, lidRubber, 'lid', 12, 0, 36));
  fittings.add(post(8, Z_LID_TOP, Z_LID_TOP + 5, lidRubber, 'lid', 6, 0, -36));
  fittings.add(post(6.3, Z_LID_TOP + 5, Z_LID_TOP + 8, lidRubber, 'lid', 16, 0, -36));
  lidGroup.add(fittings);
  consolidate(fittings);

  // Under the flat top, inside: the patch antenna of the GNSS receiver and the antenna of the radio.
  // The printed plastic lets radio through, so nothing has to stand above the deck.
  const antennas = new THREE.Group();
  antennas.name = 'antennas';
  antennas.add(block(35, 35, 1.2, 26, 0, Z_LID_CEILING - 0.6, antennaBoard, 'antenna'));
  antennas.add(block(25, 25, 4, 26, 0, Z_LID_CEILING - 3.2, antennaPatch, 'antenna'));
  antennas.add(block(12, 78, 0.4, -30, 0, Z_LID_CEILING - 0.2, antennaBoard, 'antenna'));
  antennas.add(block(7, 70, 0.3, -30, 0, Z_LID_CEILING - 0.5, antennaFoil, 'antenna'));
  consolidate(antennas);
  lidGroup.add(antennas);

  // ── Deck plate, cut from sheet, with its eight screws. The winch and the blade hang on it.
  const deckGroup = new THREE.Group();
  deckGroup.name = 'deck';
  deckGroup.add(printed('deck_plate', deckSheet, 'deck'));
  const deckScrews = new THREE.InstancedMesh(new THREE.CylinderGeometry(3 * MM, 3 * MM, 2 * MM, 10), deckSteel, 8);
  deckScrews.userData.partId = 'deck';
  for (let index = 0; index < 8; index += 1) {
    const bearing = ((index + 0.5) / 8) * Math.PI * 2;
    at(Math.cos(bearing) * 133, Math.sin(bearing) * 133, Z_DECK_TOP + 1, placer.position);
    placer.updateMatrix();
    deckScrews.setMatrixAt(index, placer.matrix);
  }
  deckScrews.instanceMatrix.needsUpdate = true;
  deckScrews.frustumCulled = false;
  deckGroup.add(deckScrews);

  // ── Winch W1 on the top of the tube: base, frame, drum, gear motor.
  const winchGroup = new THREE.Group();
  winchGroup.name = 'winch';
  winchGroup.add(printed('winch_base', winchPrint, 'winch_drum'), printed('winch_frame', winchPrint, 'winch_drum'));

  // The drum turns: it hangs in a holder on its own axis, and the print file is moved back by as much.
  const drumHolder = new THREE.Group();
  drumHolder.name = 'winch_drum_axis';
  at(0, DRUM_AXIS.y, DRUM_AXIS.z, drumHolder.position);
  const drumMesh = solid(cadGeometry('winch_drum', WATERLINE_MM), drumPrint, 'winch_drum');
  drumMesh.name = 'winch_drum';
  drumMesh.userData.keep = true;
  drumMesh.position.copy(drumHolder.position).negate();
  drumHolder.add(drumMesh);
  // The line wound on the core: a roll whose radius follows what is left on the drum.
  const lineRoll = solid(new THREE.CylinderGeometry(MM, MM, 2 * DRUM_HALF_WIDTH * MM, 28), lineBraid, 'winch_drum');
  lineRoll.name = 'line_on_drum';
  lineRoll.userData.keep = true;
  lineRoll.rotation.z = Math.PI / 2;
  drumHolder.add(lineRoll);
  winchGroup.add(drumHolder);

  // Worm gear motor behind the frame plate: gearbox on the plate, motor lying beside the drum.
  const motor = new THREE.Group();
  motor.add(block(24.5, 46, 32, -26.3, -10, DRUM_AXIS.z, motorMetal, 'winch_drum'));
  const motorCan = solid(new THREE.CylinderGeometry(12.2 * MM, 12.2 * MM, 30.8 * MM, 20), motorDark, 'winch_drum');
  motorCan.rotation.x = Math.PI / 2;
  at(-26.3, 28.4, DRUM_AXIS.z + 3, motorCan.position);
  motor.add(motorCan);
  const shaft = solid(new THREE.CylinderGeometry(3 * MM, 3 * MM, 26 * MM, 12), motorMetal, 'winch_drum');
  shaft.rotation.z = Math.PI / 2;
  at(-3, DRUM_AXIS.y, DRUM_AXIS.z, shaft.position);
  motor.add(shaft);
  winchGroup.add(motor);
  consolidate(motor);

  const hoodGroup = new THREE.Group();
  hoodGroup.name = 'winch_hood';
  hoodGroup.add(printed('winch_hood', hoodPrint, 'winch_drum'));

  // ── Ring keel: 3 kg of steel hung on four M8 rods, 400 mm under the keel plate. The pod passes
  // through the ring, which also guides it home.
  const keelGroup = new THREE.Group();
  keelGroup.name = 'ring_keel';
  keelGroup.add(
    solid(
      revolve([
        [[50, Z_RING_FOOT], [100, Z_RING_FOOT]],
        [[100, Z_RING_FOOT], [100, Z_RING_TOP]],
        [[100, Z_RING_TOP], [50, Z_RING_TOP]],
        [[50, Z_RING_TOP], [50, Z_RING_FOOT]],
      ], 56),
      keelSteel,
      'ring_keel',
    ),
  );
  for (let index = 0; index < 4; index += 1) {
    const bearing = (index * Math.PI) / 2;
    const x = Math.cos(bearing) * R_RODS;
    const y = Math.sin(bearing) * R_RODS;
    keelGroup.add(post(4, -416, 0, rodSteel, 'ring_keel', 8, x, y));
    keelGroup.add(post(6.5, Z_RING_TOP, Z_RING_TOP + 6.5, rodSteel, 'ring_keel', 6, x, y));
    keelGroup.add(post(6.5, Z_RING_FOOT - 6.5, Z_RING_FOOT, rodSteel, 'ring_keel', 6, x, y));
    keelGroup.add(post(6.5, -6.5, 0, rodSteel, 'ring_keel', 6, x, y));
  }
  consolidate(keelGroup);

  /** Sets the roll of line on the drum for a length paid out, in metres, and turns the drum by it. */
  function setLineOut(metres) {
    const left = Math.max(0, 12 - metres) * 1000;
    // Twelve metres of 0.8 mm braid fill the 14 mm drum from Ø30 to Ø45 (packing 0.6).
    const radius = Math.sqrt(DRUM_CORE * DRUM_CORE + (left * 0.8 * 0.8) / (0.6 * Math.PI * 2 * DRUM_HALF_WIDTH));
    lineRoll.scale.set(radius, 1, radius);
    drumHolder.rotation.x = (metres * 1000) / 19;
  }
  setLineOut(0);

  return {
    shell,
    tubeGroup,
    railA,
    railB,
    lidGroup,
    antennas,
    deckGroup,
    winchGroup,
    hoodGroup,
    keelGroup,
    drumMesh,
    setLineOut,
    // In the frame of the hull: where the line leaves the drum, the middle of the pod when it is
    // stowed (its top 8 mm under the winch), and the mouth of the tube.
    winchExit: at(0, 0, DRUM_AXIS.z),
    podStowed: at(0, 0, 205),
    tubeMouth: at(0, 0, -10),
    // The eye of the pod is this far above its middle, in scene units.
    deckTop: level(Z_DECK_TOP),
    winchPlate: level(Z_WINCH_PLATE),
  };
}
