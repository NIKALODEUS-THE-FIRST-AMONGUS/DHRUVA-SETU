import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { generateSolarCellTexture } from './ProceduralTextures';

/**
 * Hull DHRUVA-H2.3, the winch hull of this project, drawn from its Fusion model.
 *
 * Every size below is in millimetres as in the model, measured upward from the underside of the keel
 * plate, and turned into scene units at the last step (128 mm to the unit, so the Ø320 ice belt has
 * a radius of 1.25 units). The hull floats with the sea 266 mm up its side, 11 mm under the belt.
 *
 *   keel can        Ø220 × 170, batteries and pod cradle
 *   cone            25° flare from Ø220 to Ø320, so closing ice lifts the hull instead of crushing it
 *   ice belt        Ø320 × 55, glass-wrapped, also the fender and the lid joint
 *   lid             6 mm flange with 12 × M4 on r 153, cone 90 high, cap Ø120 over the antennas
 *   solar           two semi-flexible panels laid on the lid cone
 *   cradle tube     Ø92 outside, Ø72 bore, open at the keel plate: the pod parks inside it
 *   ring keel       3 kg steel ring, Ø200 × Ø100 × 16, hung on four M8 rods 400 mm under the hull
 *
 * There is no mast: nothing stands above the deck for ice to grip.
 */

export const MM = 1 / 128;
export const WATERLINE_MM = 266;
export const level = (zMm) => (zMm - WATERLINE_MM) * MM;

// Radius of the hull where the sea meets it, in scene units (on the cone, 11 mm under the belt).
export const WATERLINE_RADIUS = (110 + ((WATERLINE_MM - 170) / 107.2) * 50) * MM;

// Heights of the model
const Z_CAN_TOP = 170;
const Z_BELT_FOOT = 277.2;
const Z_BELT_TOP = 332.2;
const Z_FLANGE_TOP = 338.2;
const Z_CAP_SEAT = 421;
const Z_TOP = 428.2;
const Z_DECK = 262;
const Z_RING_TOP = -384;
const Z_RING_FOOT = -400;

const R_CAN = 110;
const R_BELT = 160;
const R_LID_FOOT = 146;
const R_CAP = 60;
const R_BOLTS = 153;
const R_TUBE_OUT = 46;
const R_TUBE_BORE = 36;
const R_ROD_CIRCLE = 75;

/** Height of the lid cone at a radius. */
const lidZ = (r) => Z_FLANGE_TOP + ((R_LID_FOOT - r) * (Z_CAP_SEAT - Z_FLANGE_TOP)) / (R_LID_FOOT - R_CAP);
// Angle of the lid cone above the horizontal.
const LID_SLOPE = Math.atan2(Z_CAP_SEAT - Z_FLANGE_TOP, R_LID_FOOT - R_CAP);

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
    const key = `${object.material.uuid}|${object.userData.partId || ''}|${object.castShadow ? 1 : 0}`;
    if (!batches.has(key)) batches.set(key, { material: object.material, partId: object.userData.partId, castShadow: object.castShadow, receiveShadow: object.receiveShadow, name: object.name, subsystemId: object.userData.subsystemId, pieces: [] });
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
    mesh.castShadow = batch.castShadow;
    mesh.receiveShadow = batch.receiveShadow;
    if (batch.partId) mesh.userData.partId = batch.partId;
    if (batch.subsystemId) mesh.userData.subsystemId = batch.subsystemId;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    merged.push(mesh);
  });
  return merged;
}

function solid(geometry, material, partId, shadow = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  if (partId) mesh.userData.partId = partId;
  return mesh;
}

/** A cylinder standing on the axis of the hull between two heights, in millimetres. */
function post(radius, zFrom, zTo, material, partId, sides = 20) {
  const geometry = new THREE.CylinderGeometry(radius * MM, radius * MM, (zTo - zFrom) * MM, sides);
  const mesh = solid(geometry, material, partId, false);
  mesh.position.y = level((zFrom + zTo) / 2);
  return mesh;
}

export function buildDhruvaHull({ hullGroup, solarGroup, mastGroup, winchGroup, keelGroup }) {
  // ── Materials. One material per part of the registry: the inspector lights and dims them by part.
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8ebe9, roughness: 0.42, metalness: 0.0 });
  const seam = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.9, metalness: 0.0 });
  const hullSteel = new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.32, metalness: 0.9 });
  const keelSteel = new THREE.MeshStandardMaterial({ color: 0x6c7379, roughness: 0.5, metalness: 0.75 });
  const tubeGrey = new THREE.MeshStandardMaterial({ color: 0x3b4146, roughness: 0.7, metalness: 0.0, side: THREE.DoubleSide });
  const capGrey = new THREE.MeshStandardMaterial({ color: 0xcfd4d3, roughness: 0.5, metalness: 0.0 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08d47, roughness: 0.35, metalness: 0.9 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.8, metalness: 0.0 });

  const cellTexture = generateSolarCellTexture().clone();
  cellTexture.wrapS = THREE.RepeatWrapping;
  cellTexture.wrapT = THREE.RepeatWrapping;
  cellTexture.repeat.set(3, 2);
  cellTexture.needsUpdate = true;
  const panelFace = new THREE.MeshStandardMaterial({
    color: 0x8f9bb0,
    map: cellTexture,
    roughness: 0.22,
    metalness: 0.25,
    envMapIntensity: 1.3,
  });
  const panelEdge = new THREE.MeshStandardMaterial({ color: 0x0c0f13, roughness: 0.55, metalness: 0.1 });

  // ── Lower hull: keel plate, can, cone and belt, printed in quadrants, bonded and painted white.
  const lowerHull = solid(
    revolve([
      [[52, 0], [107, 0]],
      [[107, 0], [109.1, 0.9], [110, 3]],
      [[110, 3], [R_CAN, Z_CAN_TOP - 0.5]],
      [[R_CAN, Z_CAN_TOP + 0.5], [R_BELT, Z_BELT_FOOT]],
      [[R_BELT, Z_BELT_FOOT], [R_BELT, Z_BELT_TOP - 1.8]],
      [[R_BELT, Z_BELT_TOP - 1.8], [R_BELT - 1.4, Z_BELT_TOP - 0.4]],
    ]),
    paint,
    'hull',
  );
  lowerHull.name = 'hull_lower';
  hullGroup.add(lowerHull);

  // The two O-ring joints show as fine dark lines: can to cone, and belt to lid.
  const joints = solid(
    revolve([
      [[R_CAN - 0.5, Z_CAN_TOP - 0.5], [R_CAN - 0.5, Z_CAN_TOP + 0.5]],
      [[R_BELT - 1.4, Z_BELT_TOP - 0.4], [R_BELT - 1.4, Z_BELT_TOP + 0.4]],
    ]),
    seam,
    'hull',
    false,
  );
  hullGroup.add(joints);

  // ── Lid: flange, cone, and the seat of the cap. It lifts off as one piece.
  const lidGroup = new THREE.Group();
  lidGroup.name = 'hull_lid';
  hullGroup.add(lidGroup);
  const lid = solid(
    revolve([
      [[R_BELT - 1.4, Z_BELT_TOP + 0.4], [R_BELT, Z_BELT_TOP + 1.8]],
      [[R_BELT, Z_BELT_TOP + 1.8], [R_BELT, Z_FLANGE_TOP - 1.2]],
      [[R_BELT, Z_FLANGE_TOP - 1.2], [R_BELT - 1.2, Z_FLANGE_TOP]],
      [[R_BELT - 1.2, Z_FLANGE_TOP], [R_LID_FOOT, Z_FLANGE_TOP]],
      [[R_LID_FOOT, Z_FLANGE_TOP], [R_CAP, Z_CAP_SEAT]],
    ]),
    paint,
    'hull',
  );
  lidGroup.add(lid);

  // The underside of the lid, seen when it is lifted off.
  const rawPrint = new THREE.MeshStandardMaterial({ color: 0xd4d8d6, roughness: 0.7, metalness: 0.0 });
  lidGroup.add(
    solid(
      revolve([
        [[0, Z_CAP_SEAT - 4], [R_CAP - 4, Z_CAP_SEAT - 4]],
        [[R_CAP - 4, Z_CAP_SEAT - 4], [R_LID_FOOT - 4, Z_FLANGE_TOP - 4]],
        [[R_LID_FOOT - 4, Z_FLANGE_TOP - 4], [R_LID_FOOT - 4, Z_BELT_TOP + 0.4]],
        [[R_LID_FOOT - 4, Z_BELT_TOP + 0.4], [R_BELT - 1.4, Z_BELT_TOP + 0.4]],
      ]),
      rawPrint,
      null,
      false,
    ),
  );

  // Twelve M4 button heads on r 153, outboard of the O-ring.
  const screwGeometry = new THREE.CylinderGeometry(3.8 * MM, 3.8 * MM, 2.2 * MM, 12);
  const screws = new THREE.InstancedMesh(screwGeometry, hullSteel, 12);
  screws.userData.partId = 'hull';
  screws.castShadow = false;
  screws.receiveShadow = true;
  const placer = new THREE.Object3D();
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) / 12) * Math.PI * 2;
    placer.position.set(Math.sin(angle) * R_BOLTS * MM, level(Z_FLANGE_TOP + 1.1), Math.cos(angle) * R_BOLTS * MM);
    placer.updateMatrix();
    screws.setMatrixAt(i, placer.matrix);
  }
  screws.instanceMatrix.needsUpdate = true;
  lidGroup.add(screws);

  // Something that stands on the lid cone, square to its surface, at a bearing round the hull.
  const onLid = (object, radius, bearing, lift = 0) => {
    const holder = new THREE.Group();
    holder.rotation.y = bearing;
    const tilt = new THREE.Group();
    tilt.position.set(0, level(lidZ(radius)), radius * MM);
    tilt.rotation.x = LID_SLOPE;
    object.position.y += lift * MM;
    tilt.add(object);
    holder.add(tilt);
    return holder;
  };

  // The Schrader valve of the leak test, and the membrane vent that lets the barometer breathe.
  const valve = new THREE.Group();
  const valveStem = solid(new THREE.CylinderGeometry(3.9 * MM, 3.9 * MM, 13 * MM, 12), brass, 'hull', false);
  valveStem.position.y = 6.5 * MM;
  const valveNut = solid(new THREE.CylinderGeometry(6.5 * MM, 6.5 * MM, 3 * MM, 6), brass, 'hull', false);
  valveNut.position.y = 1.5 * MM;
  const valveCap = solid(new THREE.CylinderGeometry(4.6 * MM, 4.6 * MM, 7 * MM, 12), rubber, 'hull', false);
  valveCap.position.y = 15 * MM;
  valve.add(valveStem, valveNut, valveCap);
  lidGroup.add(onLid(valve, 118, Math.PI / 2));

  const vent = new THREE.Group();
  const ventBody = solid(new THREE.CylinderGeometry(8 * MM, 8 * MM, 5 * MM, 6), rubber, 'hull', false);
  ventBody.position.y = 2.5 * MM;
  const ventTop = solid(new THREE.CylinderGeometry(6 * MM, 6.6 * MM, 3 * MM, 16), rubber, 'hull', false);
  ventTop.position.y = 6.5 * MM;
  vent.add(ventBody, ventTop);
  lidGroup.add(onLid(vent, 118, -Math.PI / 2));

  // ── Cap Ø120 over the GNSS and LoRa antennas (the plastic is transparent to radio).
  const cap = solid(
    revolve([
      [[R_CAP, Z_CAP_SEAT], [R_CAP, Z_TOP - 3]],
      [[R_CAP, Z_TOP - 3], [R_CAP - 0.8, Z_TOP - 1], [R_CAP - 3, Z_TOP]],
      [[R_CAP - 3, Z_TOP], [0, Z_TOP]],
    ], 48),
    capGrey,
    'antenna',
  );
  cap.name = 'antenna_cap';
  mastGroup.add(cap);

  // ── Solar: two semi-flexible panels that follow the cone, fore and aft.
  const PANEL_SPAN = THREE.MathUtils.degToRad(82);
  const solarPatches = [];
  [0, Math.PI].forEach((bearing, index) => {
    const edge = solid(
      revolve([[[139, lidZ(139) + 0.7], [67, lidZ(67) + 0.7]]], 20, bearing - PANEL_SPAN / 2 - 0.03, PANEL_SPAN + 0.06),
      panelEdge,
      'pv_strips',
      false,
    );
    const face = solid(
      revolve([[[135.5, lidZ(135.5) + 1.5], [70.5, lidZ(70.5) + 1.5]]], 20, bearing - PANEL_SPAN / 2, PANEL_SPAN),
      panelFace,
      'pv_strips',
      false,
    );
    face.name = `solar_patch_${index}`;
    face.userData.subsystemId = 'solar';
    solarGroup.add(edge, face);
    solarPatches.push(face);
  });

  // ── Cradle tube: open at the keel plate with a lead-in, closed at the top by the winch bell.
  const tube = solid(
    revolve([
      [[0, 286], [R_TUBE_BORE, 286]],
      [[R_TUBE_BORE, 286], [R_TUBE_BORE, -4]],
      [[R_TUBE_BORE, -4], [40, -8]],
      [[40, -8], [52, -8]],
      [[52, -8], [52, 0]],
    ], 40),
    tubeGrey,
    'hull',
    false,
  );
  tube.name = 'cradle_tube';
  hullGroup.add(tube);

  // ── What stands inside. Seen when the lid is lifted, or through the hull when a part is picked.
  const inside = new THREE.Group();
  inside.name = 'hull_inside';
  hullGroup.add(inside);

  const plastic = new THREE.MeshStandardMaterial({ color: 0xd9dcda, roughness: 0.6 });
  const board = new THREE.MeshStandardMaterial({ color: 0x1f5d3a, roughness: 0.55 });
  const module = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.5, metalness: 0.2 });
  const cellWrap = new THREE.MeshStandardMaterial({ color: 0x2f6fb3, roughness: 0.45 });

  // Inner faces of the lower hull: the top of the belt with its O-ring groove, the belt ring, the
  // cone wall, the can wall and the keel plate.
  const liner = solid(
    revolve([
      [[R_BELT - 1.4, Z_BELT_TOP - 0.4], [140, Z_BELT_TOP - 0.4]],
      [[140, Z_BELT_TOP - 0.4], [140, Z_BELT_FOOT]],
      [[140, Z_BELT_FOOT], [155.6, Z_BELT_FOOT]],
      [[155.6, Z_BELT_FOOT], [105.6, Z_CAN_TOP]],
      [[105.6, Z_CAN_TOP], [105.6, 4]],
      [[105.6, 4], [R_TUBE_OUT, 4]],
    ]),
    rawPrint,
    null,
    false,
  );
  liner.name = 'hull_liner';
  inside.add(liner);

  const tubeWall = post(R_TUBE_OUT, 4, Z_DECK, plastic, null, 32);
  tubeWall.castShadow = false;
  inside.add(tubeWall);

  // Rail A: four 32700 cells standing round the tube in the keel can, the warmest place on board.
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const cell = post(16, 12, 82, cellWrap, null, 16);
    cell.castShadow = false;
    cell.position.x = Math.cos(angle) * 72 * MM;
    cell.position.z = Math.sin(angle) * 72 * MM;
    inside.add(cell);
  }

  // The carrier board hangs upright on its blade tray on the +x side, face x = 63 mm, z 168 to 253.
  const tray = solid(new THREE.BoxGeometry(3 * MM, 96 * MM, 112 * MM), plastic, null, false);
  tray.position.set(58.5 * MM, level(214), 0);
  const carrier = solid(new THREE.BoxGeometry(1.6 * MM, 85 * MM, 105 * MM), board, null, false);
  carrier.position.set(63.8 * MM, level(210.5), 0);
  const devkitA = solid(new THREE.BoxGeometry(9 * MM, 28 * MM, 63 * MM), module, null, false);
  devkitA.position.set(69.5 * MM, level(232), 6 * MM);
  const devkitB = solid(new THREE.BoxGeometry(7 * MM, 22 * MM, 50 * MM), module, null, false);
  devkitB.position.set(68.5 * MM, level(196), -18 * MM);
  inside.add(tray, carrier, devkitA, devkitB);

  // Rail B on the -x side balances the carrier.
  const railB = solid(new THREE.BoxGeometry(20 * MM, 65 * MM, 65 * MM), cellWrap, null, false);
  railB.position.set(-68 * MM, level(200.5), 0);
  inside.add(railB);

  // ── Deck plate with the winch under its bell cover. The tether drops straight down the tube.
  const deck = post(138.5, Z_DECK, Z_DECK + 5, plastic, null, 48);
  deck.castShadow = false;
  winchGroup.add(deck);

  const winchPaint = new THREE.MeshStandardMaterial({ color: 0xc9cdcb, roughness: 0.5 });
  const bell = solid(
    revolve([
      [[44, Z_DECK + 5], [44, Z_DECK + 76]],
      [[44, Z_DECK + 76], [42.5, Z_DECK + 80.5], [38, Z_DECK + 82]],
      [[38, Z_DECK + 82], [0, Z_DECK + 82]],
    ], 32),
    winchPaint,
    'winch_drum',
    false,
  );
  bell.name = 'winch_bell';
  bell.userData.keep = true;
  bell.userData.subsystemId = 'motor';
  winchGroup.add(bell);

  const drumMetal = new THREE.MeshStandardMaterial({ color: 0x8c949b, roughness: 0.4, metalness: 0.7 });
  const drumMesh = solid(new THREE.CylinderGeometry(24 * MM, 24 * MM, 36 * MM, 24), drumMetal, 'winch_drum', false);
  drumMesh.name = 'winch_drum';
  drumMesh.userData.keep = true;
  drumMesh.userData.subsystemId = 'motor';
  drumMesh.rotation.z = Math.PI / 2;
  drumMesh.position.set(0, level(Z_DECK + 42), 0);
  winchGroup.add(drumMesh);

  // ── Ring keel: 3 kg of steel on four M8 rods, 400 mm under the keel plate.
  const ring = solid(
    revolve([
      [[50, Z_RING_FOOT], [100, Z_RING_FOOT]],
      [[100, Z_RING_FOOT], [100, Z_RING_TOP]],
      [[100, Z_RING_TOP], [50, Z_RING_TOP]],
      [[50, Z_RING_TOP], [50, Z_RING_FOOT]],
    ], 56),
    keelSteel,
    'hull',
    false,
  );
  ring.name = 'ring_keel';
  keelGroup.add(ring);

  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const x = Math.cos(angle) * R_ROD_CIRCLE * MM;
    const z = Math.sin(angle) * R_ROD_CIRCLE * MM;
    const boss = post(9, -10, 0, paint, 'hull', 14);
    const rod = post(4, -412, -10, hullSteel, 'hull', 8);
    const upperNut = post(6.5, Z_RING_TOP, Z_RING_TOP + 6.5, hullSteel, 'hull', 6);
    const lowerNut = post(6.5, Z_RING_FOOT - 6.5, Z_RING_FOOT, hullSteel, 'hull', 6);
    [boss, rod, upperNut, lowerNut].forEach((part) => {
      part.position.x = x;
      part.position.z = z;
    });
    // The bosses belong to the hull and stay with it when the keel is lowered.
    hullGroup.add(boss);
    keelGroup.add(rod, upperNut, lowerNut);
  }

  // The mooring is made fast to an eye on the rim of the ring, clear of the pod's path through it.
  const eyeSteel = keelSteel.clone();
  const mooringEye = solid(new THREE.TorusGeometry(9 * MM, 2.5 * MM, 8, 16), eyeSteel, 'tether', false);
  mooringEye.name = 'mooring_eye';
  mooringEye.userData.keep = true;
  mooringEye.userData.subsystemId = 'mooring';
  mooringEye.position.set(100 * MM, level(Z_RING_FOOT - 8), 0);
  keelGroup.add(mooringEye);

  // ── Fewer, larger meshes: one for each material of each group that moves as one piece.
  consolidate(lidGroup);
  consolidate(inside);
  // What is left directly under the hull group: lower hull, joints, tube, bosses.
  const loose = new THREE.Group();
  loose.name = 'hull_shell';
  [...hullGroup.children].forEach((child) => {
    if (child !== lidGroup && child !== inside) loose.add(child);
  });
  hullGroup.add(loose);
  consolidate(loose);
  const mergedPanels = consolidate(solarGroup);
  consolidate(mastGroup);
  consolidate(winchGroup);
  consolidate(keelGroup);
  solarPatches.length = 0;
  mergedPanels.filter((mesh) => mesh.material === panelFace).forEach((mesh) => solarPatches.push(mesh));

  // The inside cannot be seen through a closed hull, so it is not drawn until the hull is opened
  // or a part is picked and the rest turns to glass.
  inside.visible = false;
  winchGroup.visible = false;

  return {
    lidGroup,
    inside,
    drumMesh,
    bell,
    solarPatches,
    mooringEye,
    hoverMaterials: [paint, capGrey, panelFace],
    // Where the tether leaves the winch, and where the middle of the pod rests when it is parked
    // (its lower end 20 mm above the mouth of the tube), in the frame of the hull.
    winchExit: new THREE.Vector3(0, level(Z_DECK + 18), 0),
    podDocked: new THREE.Vector3(0, level(20 + 110), 0),
    tubeMouth: new THREE.Vector3(0, level(-8), 0),
    mooringPoint: new THREE.Vector3(100 * MM, level(Z_RING_FOOT - 8), 0),
  };
}
