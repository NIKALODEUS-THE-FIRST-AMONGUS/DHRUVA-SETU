import * as THREE from 'three';
import { UNITS_PER_METRE, SWELL_COUNT, WAVE_COUNT } from './OceanVFX';

/**
 * Sea ice of the marginal ice zone, at the scale of the buoy (one unit is 128 mm).
 *
 * Three kinds are drawn, as they are met at the ice edge:
 *   brash    broken pieces a few decimetres across, clear and angular;
 *   pancake  round plates half a metre to a metre and a half across, with the raised rim they get
 *            from knocking against each other;
 *   floes    snow-covered plates several metres across, standing two or three decimetres out of
 *            the water.
 *
 * Every piece is an instance of one of a few shapes. The graphics chip moves them: it evaluates the
 * same table of waves as the sea, so a piece rides, tilts and is pushed sideways exactly as the water
 * under it, carries the whole field along with the current, wraps it around the point the camera
 * looks at (the field has no end), and steers each piece around the hull. The processor only adds
 * up the drift, once a frame.
 */

export function mulberry32(seedValue) {
  let state = (Math.abs(Math.floor(seedValue)) || 987654321) >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An irregular closed outline: radius for each of `points` directions, the largest being 1. */
export function buildOutline(random, points, irregularity, jitter) {
  const harmonics = [2, 3, 4, 5, 7].map((order) => ({
    order,
    amplitude: (irregularity * random()) / Math.pow(order, 0.6),
    phase: random() * Math.PI * 2,
  }));
  const radii = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    let radius = 1;
    for (const harmonic of harmonics) {
      radius += harmonic.amplitude * Math.sin(harmonic.order * angle + harmonic.phase);
    }
    radius += (random() - 0.5) * jitter;
    radii.push(Math.max(0.35, radius));
  }
  const largest = Math.max(...radii);
  return radii.map((radius) => radius / largest);
}

/**
 * Build a piece of ice from rings stacked along its outline.
 * `sections` are lists of rings that share vertices inside a section and not across sections, which
 * leaves a sharp edge between, for example, the snow on top and the ice face below it.
 * A ring is { scale, y, color, rough, wobble, twist }: a share of the outline radius, a height, a
 * colour, how much the height and the radius of each vertex may wander, and how far the ring may be
 * turned against its neighbours.
 */
export function buildPiece(random, outline, sections, caps) {
  const points = outline.length;
  const positions = [];
  const colors = [];
  const indices = [];

  const pushVertex = (x, y, z, color, shade) => {
    positions.push(x, y, z);
    colors.push(color[0] * shade, color[1] * shade, color[2] * shade);
    return positions.length / 3 - 1;
  };

  sections.forEach((rings, sectionIndex) => {
    const ringStart = [];
    rings.forEach((ring) => {
      ringStart.push(positions.length / 3);
      // A ring may be turned a little against its neighbours, so that features do not line up
      // from the middle to the rim like the ribs of an umbrella.
      const turn = ring.twist ? (random() - 0.5) * ring.twist : 0;
      for (let i = 0; i < points; i++) {
        const angle = (i / points) * Math.PI * 2 + turn;
        const radius = outline[i] * ring.scale * (1 + (random() - 0.5) * (ring.wobble || 0));
        const y = ring.y + (random() - 0.5) * (ring.rough || 0);
        pushVertex(Math.cos(angle) * radius, y, Math.sin(angle) * radius, ring.color, 0.96 + random() * 0.08);
      }
    });
    for (let ring = 0; ring < rings.length - 1; ring++) {
      const upper = ringStart[ring];
      const lower = ringStart[ring + 1];
      for (let i = 0; i < points; i++) {
        const next = (i + 1) % points;
        indices.push(upper + i, upper + next, lower + i);
        indices.push(upper + next, lower + next, lower + i);
      }
    }
    if (sectionIndex === 0 && caps.top) {
      const centre = pushVertex(0, caps.top.y, 0, caps.top.color, 1);
      const first = ringStart[0];
      for (let i = 0; i < points; i++) {
        indices.push(centre, first + ((i + 1) % points), first + i);
      }
    }
    if (sectionIndex === sections.length - 1 && caps.bottom) {
      const centre = pushVertex(0, caps.bottom.y, 0, caps.bottom.color, 1);
      const last = ringStart[ringStart.length - 1];
      for (let i = 0; i < points; i++) {
        indices.push(centre, last + i, last + ((i + 1) % points));
      }
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const SNOW = [0.93, 0.95, 0.97];
const RIME = [0.97, 0.98, 0.99];
const WET_ICE = [0.68, 0.78, 0.82];
const ICE_FACE = [0.6, 0.74, 0.81];
const CLEAR_ICE = [0.72, 0.86, 0.92];
const SUNK_ICE = [0.2, 0.42, 0.49];
const FOOT_ICE = [0.52, 0.68, 0.73];

function buildBrash(random) {
  const outline = buildOutline(random, 6 + Math.floor(random() * 3), 0.55, 0.45);
  return buildPiece(
    random,
    outline,
    [
      [
        { scale: 0.56, y: 0.3, color: CLEAR_ICE, rough: 0.2, wobble: 0.35, twist: 0.5 },
        { scale: 0.95, y: 0.13, color: CLEAR_ICE, rough: 0.1, wobble: 0.16 },
        { scale: 1.0, y: 0.0, color: WET_ICE, rough: 0.03 },
        { scale: 0.8, y: -0.7, color: SUNK_ICE, rough: 0.2, wobble: 0.2 },
      ],
    ],
    { top: { y: 0.33, color: RIME }, bottom: { y: -1.0, color: SUNK_ICE } },
  );
}

function buildPancake(random) {
  const outline = buildOutline(random, 16, 0.15, 0.03);
  return buildPiece(
    random,
    outline,
    [
      [
        { scale: 0.5, y: 0.2, color: SNOW, rough: 0.02 },
        { scale: 0.84, y: 0.23, color: SNOW, rough: 0.03 },
        { scale: 0.93, y: 0.36, color: RIME, rough: 0.05 },
        { scale: 0.99, y: 0.3, color: RIME, rough: 0.04 },
        { scale: 1.035, y: 0.03, color: WET_ICE, rough: 0.02 },
        { scale: 0.93, y: -0.75, color: SUNK_ICE, rough: 0.1 },
      ],
    ],
    { top: { y: 0.2, color: SNOW }, bottom: { y: -0.9, color: SUNK_ICE } },
  );
}

function buildFloe(random) {
  const outline = buildOutline(random, 22, 0.34, 0.12);
  return buildPiece(
    random,
    outline,
    [
      // The snow on top: gently drifted, rounded where it meets the edge.
      [
        { scale: 0.28, y: 1.02, color: SNOW, rough: 0.26 },
        { scale: 0.56, y: 1.0, color: SNOW, rough: 0.3 },
        { scale: 0.8, y: 0.97, color: SNOW, rough: 0.22 },
        { scale: 0.94, y: 0.9, color: SNOW, rough: 0.08 },
        { scale: 0.995, y: 0.62, color: RIME, rough: 0.05 },
      ],
      // The ice face below it, down to the foot that the waves have cut under the waterline.
      [
        { scale: 1.0, y: 0.62, color: ICE_FACE, rough: 0.0 },
        { scale: 1.0, y: 0.02, color: WET_ICE, rough: 0.0 },
        { scale: 1.04, y: -0.25, color: FOOT_ICE, rough: 0.04 },
        { scale: 1.0, y: -1.0, color: SUNK_ICE, rough: 0.1 },
        { scale: 0.9, y: -3.2, color: SUNK_ICE, rough: 0.3 },
      ],
    ],
    { top: { y: 1.04, color: SNOW }, bottom: { y: -3.5, color: SUNK_ICE } },
  );
}

// Declarations the vertex shader of every piece needs.
const FLOE_DECLARATIONS = /* glsl */ `
  #define FLOE_SWELLS ${SWELL_COUNT}
  uniform float u_waveTime;
  uniform float u_height;
  uniform float u_choppiness;
  uniform vec3 u_waveA[${WAVE_COUNT}];
  uniform vec2 u_waveB[${WAVE_COUNT}];
  uniform vec2 u_fieldCentre;
  uniform vec2 u_fieldDrift;
  uniform float u_fieldHalf;
  uniform vec2 u_buoyPos;
  uniform float u_buoyRadius;
  vec3 floeWorld;
  vec2 floeTilt;
`;

// Where the piece is this frame: carried by the drift, wrapped around the camera, lifted and tilted
// by the waves long enough to move it, and kept clear of the hull.
const FLOE_PLACE = /* glsl */ `
  vec3 floeBase = instanceMatrix[3].xyz;
  float floeRadius = length(instanceMatrix[0].xyz);
  vec2 floeRest = floeBase.xz + u_fieldDrift;
  vec2 fromCentre = mod(floeRest - u_fieldCentre + u_fieldHalf, 2.0 * u_fieldHalf) - u_fieldHalf;
  floeRest = u_fieldCentre + fromCentre;
  // Toward the rim of the field a piece shrinks to nothing, so none ever appears from thin air.
  float floeGrow = 1.0 - smoothstep(0.8, 0.98, length(fromCentre) / u_fieldHalf);
  float floeHeave = 0.0;
  vec2 floeShift = vec2(0.0);
  floeTilt = vec2(0.0);
  for (int i = 0; i < FLOE_SWELLS; i++) {
    vec2 dir = u_waveA[i].xy;
    float k = u_waveA[i].z;
    // A wave much shorter than the piece passes under it without lifting it.
    float follows = 1.0 - smoothstep(0.5, 1.6, floeRadius * k);
    float amplitude = u_waveB[i].x * u_height * follows;
    float phase = k * dot(dir, floeRest) - u_waveB[i].y * u_waveTime;
    float s = sin(phase);
    floeHeave += amplitude * cos(phase);
    floeShift -= dir * (u_choppiness * amplitude * s);
    floeTilt -= dir * (amplitude * k * s);
  }
  vec2 floeCentre = floeRest + floeShift;
  vec2 fromHull = floeCentre - u_buoyPos;
  float hullClearance = u_buoyRadius + floeRadius * 0.92 + 0.2;
  float hullDistance = max(length(fromHull), 0.0001);
  if (hullDistance < hullClearance) {
    floeCentre = u_buoyPos + fromHull / hullDistance * hullClearance;
  }
  vec3 floeOffset = (instanceMatrix * vec4(position, 1.0)).xyz - floeBase;
  floeOffset *= floeGrow;
  floeOffset.y += dot(floeTilt, floeOffset.xz);
  floeWorld = vec3(floeCentre.x, floeBase.y + floeHeave - (1.0 - floeGrow) * 1.5, floeCentre.y) + floeOffset;
`;

const FLOE_NORMAL = /* glsl */ `
  vec3 transformedNormal = objectNormal;
  mat3 floeBasis = mat3(instanceMatrix);
  transformedNormal /= vec3(dot(floeBasis[0], floeBasis[0]), dot(floeBasis[1], floeBasis[1]), dot(floeBasis[2], floeBasis[2]));
  transformedNormal = normalize(floeBasis * transformedNormal);
  // The piece leans with the water: lean its normals the same way.
  transformedNormal = normalize(vec3(
    transformedNormal.x - floeTilt.x * transformedNormal.y,
    transformedNormal.y + dot(floeTilt, transformedNormal.xz),
    transformedNormal.z - floeTilt.y * transformedNormal.y
  ));
  transformedNormal = mat3(viewMatrix) * transformedNormal;
  #ifdef FLIP_SIDED
    transformedNormal = -transformedNormal;
  #endif
`;

const FLOE_PROJECT = /* glsl */ `
  vec4 mvPosition = viewMatrix * vec4(floeWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
`;

const FLOE_WORLD = /* glsl */ `
  #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
    vec4 worldPosition = vec4(floeWorld, 1.0);
  #endif
`;

function floatOnTheSea(material, fieldUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, fieldUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FLOE_DECLARATIONS}`)
      .replace('#include <beginnormal_vertex>', `${FLOE_PLACE}\n#include <beginnormal_vertex>`)
      .replace('#include <defaultnormal_vertex>', FLOE_NORMAL)
      .replace('#include <project_vertex>', FLOE_PROJECT)
      .replace('#include <worldpos_vertex>', FLOE_WORLD);
  };
  material.customProgramCacheKey = () => 'ice-on-the-sea';
}

/** Scatter pieces over a square so that none of one kind overlaps another of its kind. */
function scatter(random, count, halfSize, radiusOf, gap) {
  const wanted = [];
  for (let i = 0; i < count; i++) wanted.push(radiusOf(random()));
  wanted.sort((a, b) => b - a);

  const cell = Math.max(wanted[0] * 2 + gap, 1);
  const cells = Math.ceil((halfSize * 2) / cell);
  const grid = new Map();
  const placed = [];
  const keyOf = (cx, cz) => cx * 100003 + cz;

  for (const radius of wanted) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = (random() * 2 - 1) * halfSize;
      const z = (random() * 2 - 1) * halfSize;
      const cx = Math.floor((x + halfSize) / cell);
      const cz = Math.floor((z + halfSize) / cell);
      let free = true;
      for (let dx = -1; dx <= 1 && free; dx++) {
        for (let dz = -1; dz <= 1 && free; dz++) {
          // The field repeats, so a piece at one edge has neighbours at the other.
          const nx = (cx + dx + cells) % cells;
          const nz = (cz + dz + cells) % cells;
          const bucket = grid.get(keyOf(nx, nz));
          if (!bucket) continue;
          for (const other of bucket) {
            let ox = Math.abs(other.x - x);
            let oz = Math.abs(other.z - z);
            if (ox > halfSize) ox = halfSize * 2 - ox;
            if (oz > halfSize) oz = halfSize * 2 - oz;
            const reach = other.radius + radius + gap;
            if (ox * ox + oz * oz < reach * reach) {
              free = false;
              break;
            }
          }
        }
      }
      if (!free) continue;
      const piece = { x, z, radius };
      placed.push(piece);
      const key = keyOf(cx, cz);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(piece);
      break;
    }
  }

  // Shuffled, so that drawing only the first part of the list thins the field evenly.
  for (let i = placed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [placed[i], placed[j]] = [placed[j], placed[i]];
  }
  return placed;
}

const KINDS = [
  {
    name: 'brash',
    build: buildBrash,
    shapes: 3,
    count: 1800,
    halfSize: 150,
    gap: 0.15,
    radiusOf: (u) => 0.3 + 1.1 * u * u,
    heightOf: (radius, u) => radius * (0.7 + 0.7 * u),
    material: { roughness: 0.28, flatShading: true, envMapIntensity: 1.0 },
  },
  {
    name: 'pancake',
    build: buildPancake,
    shapes: 3,
    count: 2600,
    halfSize: 300,
    gap: 0.35,
    radiusOf: (u) => 1.5 + 4.2 * u * u,
    heightOf: (radius, u) => 0.85 + 0.5 * u,
    material: { roughness: 0.72, flatShading: false, envMapIntensity: 0.9 },
  },
  {
    name: 'floe',
    build: buildFloe,
    shapes: 2,
    count: 380,
    halfSize: 1700,
    gap: 4,
    radiusOf: (u) => 9 + 34 * u * u,
    heightOf: (radius, u) => 1.3 + 1.2 * u,
    material: { roughness: 0.9, flatShading: false, envMapIntensity: 0.85 },
  },
];

export function createSeaIceFloes(ocean, seed = 20260527) {
  const group = new THREE.Group();
  group.name = 'seaIce';
  const random = mulberry32(seed);

  const sea = ocean.material.uniforms;
  const drift = new THREE.Vector2(0, 0);
  const centre = new THREE.Vector2(0, 0);
  const meshes = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  KINDS.forEach((kind) => {
    const fieldUniforms = {
      u_waveTime: sea.u_waveTime,
      u_height: sea.u_height,
      u_choppiness: sea.u_choppiness,
      u_waveA: sea.u_waveA,
      u_waveB: sea.u_waveB,
      u_buoyPos: sea.u_buoyPos,
      u_buoyRadius: sea.u_buoyRadius,
      u_fieldCentre: { value: centre },
      u_fieldDrift: { value: drift },
      u_fieldHalf: { value: kind.halfSize },
    };
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0,
      ...kind.material,
    });
    floatOnTheSea(material, fieldUniforms);

    const pieces = scatter(random, kind.count, kind.halfSize, kind.radiusOf, kind.gap);
    const perShape = Math.ceil(pieces.length / kind.shapes);
    for (let shape = 0; shape < kind.shapes; shape++) {
      const members = pieces.slice(shape * perShape, (shape + 1) * perShape);
      if (!members.length) continue;
      const mesh = new THREE.InstancedMesh(kind.build(random), material, members.length);
      mesh.name = `ice_${kind.name}_${shape}`;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      members.forEach((piece, index) => {
        dummy.position.set(piece.x, 0, piece.z);
        dummy.rotation.set(0, random() * Math.PI * 2, 0);
        dummy.scale.set(piece.radius, kind.heightOf(piece.radius, random()), piece.radius);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        const shade = 0.9 + random() * 0.1;
        tint.setRGB(shade, shade * (0.99 + random() * 0.01), shade * (1.0 + random() * 0.02));
        mesh.setColorAt(index, tint);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      meshes.push({ mesh, total: members.length });
      group.add(mesh);
    }
  });

  let density = 0.55;
  let cover = 0.6;
  let shown = -1;
  let lastTime = null;

  function applyCount() {
    // Region and settings give the density; the scene of the day says how close the pack is.
    const share = THREE.MathUtils.clamp(density * (0.35 + 1.1 * cover), 0, 1);
    if (Math.abs(share - shown) < 0.002) return;
    shown = share;
    meshes.forEach((entry) => {
      entry.mesh.count = Math.max(0, Math.min(entry.total, Math.round(entry.total * share)));
    });
  }
  applyCount();

  return {
    group,

    setDensity: (value) => {
      density = Math.max(0, Math.min(1, value));
      applyCount();
    },

    /** Ice cover of the scene of the day (scenePresets.js). */
    applyScene: (scene) => {
      cover = scene.ice.cover;
      applyCount();
    },

    /**
     * @param time        seconds of the simulation
     * @param currentData the current model's answer; `iceDrift` is in metres per second
     * @param focus       point the camera looks at: the field is kept around it
     */
    update: (time, currentData = null, focus = null) => {
      const step = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
      lastTime = time;
      const iceDrift = currentData && currentData.iceDrift ? currentData.iceDrift : { x: -0.09, z: 0.01 };
      drift.x += iceDrift.x * UNITS_PER_METRE * step;
      drift.y += iceDrift.z * UNITS_PER_METRE * step;
      if (focus) centre.set(focus.x, focus.z);
    },

    dispose: () => {
      meshes.forEach((entry) => {
        entry.mesh.geometry.dispose();
        entry.mesh.material.dispose();
      });
    },
  };
}
