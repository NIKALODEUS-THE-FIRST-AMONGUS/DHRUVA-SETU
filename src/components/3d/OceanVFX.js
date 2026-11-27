import * as THREE from 'three';
import { SKY_GLSL } from './SkyVFX';
import { UNITS_PER_METRE } from './sceneScale';

/**
 * The sea surface.
 *
 * One table of waves drives everything: the vertex shader moves the mesh with it, the fragment shader
 * takes its slopes for the light, and `sample` evaluates the same table on the processor, so the hull
 * and the ice sit exactly on the water that is drawn.
 *
 * The scene is at the scale of the buoy: one unit is 128 mm, so the belt of the hull (320 mm across)
 * has a radius of 1.25 units. Gravity is scaled the same way, which makes a wave one metre long move
 * as fast here as it does at sea. The waves are those of a lead between floes in a breeze: a few
 * metres long, a few centimetres to two decimetres high.
 *
 * The mesh is a disc of rings that grow outward: fine around the point the camera looks at, reaching
 * the horizon, with no edge to the sea and no triangles wasted far away.
 */

export { UNITS_PER_METRE };
const GRAVITY = 9.81 * UNITS_PER_METRE;

// wavelength (units), amplitude (units), bearing offset from the swell (degrees)
const SWELL = [
  [96.0, 0.5, 0],
  [58.0, 0.42, 18],
  [37.0, 0.27, -27],
  [23.5, 0.16, 52],
  [15.0, 0.1, -63],
  [9.6, 0.06, 117],
  [6.2, 0.035, -8],
];
// Shorter waves: too small to move the mesh, they only tilt the light.
const RIPPLE = [
  [4.1, 0.021, 35],
  [2.9, 0.014, -52],
  [2.0, 0.009, 88],
];
// The longest swells change so slowly across the mesh that their slope can be worked out at the
// vertices and carried to the pixels; only the shorter waves are evaluated for every pixel.
const LONG_SWELLS = 4;
export const SWELL_COUNT = SWELL.length;
export const WAVE_COUNT = SWELL.length + RIPPLE.length;

const RINGS = 150;
const SEGMENTS = 224;
const INNER_RADIUS = 0.45;
const OUTER_RADIUS = 5200;
const RING_GROWTH = Math.pow(OUTER_RADIUS / INNER_RADIUS, 1 / (RINGS - 1));

const VERTEX = /* glsl */ `
  #define SWELLS ${SWELL.length}
  #define LONG ${LONG_SWELLS}
  uniform float u_waveTime;
  uniform float u_height;
  uniform float u_choppiness;
  uniform float u_ringStep;
  uniform vec3 u_waveA[${WAVE_COUNT}]; // direction.x, direction.z, wavenumber
  uniform vec2 u_waveB[${WAVE_COUNT}]; // amplitude, angular frequency

  varying vec3 vWorld;
  varying vec2 vRest;
  varying vec2 vLongSlope;
  varying vec3 vLongPinch;

  void main() {
    vec4 rest = modelMatrix * vec4(position, 1.0);
    vec2 longSlope = vec2(0.0);
    vec3 longPinch = vec3(0.0);
    vRest = rest.xz;
    vec3 moved = rest.xyz;
    // Near the horizon a wave is a fraction of a pixel; flat water there keeps the horizon a clean line.
    float reach = 1.0 - smoothstep(1400.0, 4200.0, length(rest.xz - cameraPosition.xz));
    // A wave is only moved by the mesh where the rings are close enough to carry it.
    float spacing = max(length(position.xz) * u_ringStep, 0.05);
    for (int i = 0; i < SWELLS; i++) {
      vec2 dir = u_waveA[i].xy;
      float k = u_waveA[i].z;
      float carried = 1.0 - smoothstep(0.16, 0.36, spacing * k / 6.2832);
      float amplitude = u_waveB[i].x * u_height * reach * carried;
      float phase = k * dot(dir, rest.xz) - u_waveB[i].y * u_waveTime;
      float s = sin(phase);
      float c = cos(phase);
      moved.y += amplitude * c;
      moved.xz -= dir * (u_choppiness * amplitude * s);
      if (i < LONG) {
        float ka = k * amplitude;
        longSlope += dir * (ka * s);
        float pinch = u_choppiness * ka * c;
        longPinch += vec3(pinch * dir.x * dir.x, pinch * dir.y * dir.y, pinch * dir.x * dir.y);
      }
    }
    vLongSlope = longSlope;
    vLongPinch = longPinch;
    vWorld = moved;
    gl_Position = projectionMatrix * viewMatrix * vec4(moved, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  #define WAVES ${WAVE_COUNT}
  #define SWELLS ${SWELL.length}
  #define LONG ${LONG_SWELLS}
  ${SKY_GLSL}
  uniform float u_time;
  uniform float u_waveTime;
  uniform float u_height;
  uniform float u_choppiness;
  uniform vec3 u_waveA[WAVES];
  uniform vec2 u_waveB[WAVES];
  uniform sampler2D u_detail; // rg: slope of fine ripples, b: height, a: a second, coarser noise
  uniform vec3 u_deep;
  uniform vec3 u_scatter;
  uniform float u_sunIntensity;
  uniform float u_foam;
  uniform vec2 u_buoyPos;
  uniform float u_buoyRadius;
  uniform vec3 u_fogColor;
  uniform float u_fogDensity;
  uniform float u_underwater; // 1 when the camera is below the surface
  uniform float u_hullHole;   // share of the waterline radius inside which no water is drawn

  varying vec3 vWorld;
  varying vec2 vRest;
  varying vec2 vLongSlope;
  varying vec3 vLongPinch;

  void main() {
    // The hull stands in the sea: inside its waterline there is hull, not water.
    if (length(vWorld.xz - u_buoyPos) < u_buoyRadius * u_hullHole) discard;

    vec3 toCamera = cameraPosition - vWorld;
    float dist = length(toCamera);
    vec3 view = toCamera / dist;

    // Slopes of every wave at the point of the sea that was carried here.
    float squeeze = 0.0;
    float dxx = vLongPinch.x;
    float dzz = vLongPinch.y;
    float dxz = vLongPinch.z;
    vec2 slope = vLongSlope;
    float rippleKeep = 1.0 - smoothstep(30.0, 240.0, dist);
    for (int i = LONG; i < WAVES; i++) {
      vec2 dir = u_waveA[i].xy;
      float k = u_waveA[i].z;
      float ka = k * u_waveB[i].x * u_height;
      float phase = k * dot(dir, vRest) - u_waveB[i].y * u_waveTime;
      float s = sin(phase);
      float c = cos(phase);
      if (i < SWELLS) {
        slope += dir * (ka * s);
        float pinch = u_choppiness * ka * c;
        dxx += pinch * dir.x * dir.x;
        dzz += pinch * dir.y * dir.y;
        dxz += pinch * dir.x * dir.y;
      } else {
        // Ripples are shorter than a far pixel: they would only sparkle there.
        slope += dir * (ka * s * rippleKeep);
      }
    }
    squeeze = dxx + dzz;
    vec3 tangentX = vec3(1.0 - dxx, -slope.x, -dxz);
    vec3 tangentZ = vec3(-dxz, -slope.y, 1.0 - dzz);
    vec3 normal = normalize(cross(tangentZ, tangentX));

    // Capillary detail: three layers of the same noise sliding over each other.
    float detailKeep = 1.0 - smoothstep(14.0, 200.0, dist);
    vec2 drift = vec2(u_time * 0.31, u_time * 0.19);
    vec4 detailA = texture2D(u_detail, vRest * 0.052 + drift * 0.11);
    vec4 detailB = texture2D(u_detail, vRest * 0.171 - drift * 0.23);
    vec4 detailC = texture2D(u_detail, vRest * 0.63 + drift.yx * 0.41);
    vec2 fine = (detailA.rg - 0.5) * 0.9 + (detailB.rg - 0.5) * 0.7 + (detailC.rg - 0.5) * 0.45 * (1.0 - smoothstep(4.0, 46.0, dist));
    float roughSea = clamp(u_height * 0.55, 0.25, 1.2);
    normal = normalize(normal + vec3(fine.x, 0.0, fine.y) * (0.34 * roughSea * detailKeep));

    // Far away many small faces share one pixel: the light there is that of the average face.
    float far = smoothstep(120.0, 1500.0, dist);
    normal = normalize(mix(normal, vec3(0.0, 1.0, 0.0), far * 0.88));

    vec3 light = normalize(u_sunDir);
    vec3 color;

    if (gl_FrontFacing) {
      float nv = max(dot(normal, view), 0.0);
      // The faces we see at a grazing angle lean toward us, so a rough sea never mirrors fully.
      float facing = max(nv, mix(0.02, 0.2, far));
      float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);

      vec3 mirrored = reflect(-view, normal);
      mirrored.y = abs(mirrored.y) + mix(0.015, 0.16, far);
      vec3 reflection = skyGradient(normalize(mirrored));

      // Body of the water: near black in the troughs, lit from inside where a crest is thin.
      float crest = smoothstep(-0.4, 1.0, vWorld.y / max(u_height * 1.1, 0.2));
      vec3 flatLight = normalize(vec3(light.x, 0.0, light.z) + vec3(0.0001, 0.0, 0.0));
      float throughCrest = pow(max(dot(view, -flatLight), 0.0), 3.0);
      vec3 body = u_deep + u_scatter * (0.16 + 0.42 * crest) * (0.35 + 0.65 * u_sunIntensity);
      body += u_scatter * u_sunColor * (throughCrest * crest * 0.85 * u_sunIntensity);
      body += u_scatter * max(dot(normal, light), 0.0) * 0.22 * u_sunIntensity;

      color = mix(body, reflection, fresnel);

      // The glitter path: sharp points near the camera, a broad band toward the horizon.
      vec3 halfway = normalize(view + light);
      float shininess = mix(620.0, 55.0, smoothstep(6.0, 700.0, dist));
      float glint = pow(max(dot(normal, halfway), 0.0), shininess) * (shininess + 8.0) * 0.013;
      float glintFresnel = 0.02 + 0.98 * pow(1.0 - max(dot(view, halfway), 0.0), 5.0);
      color += u_sunColor * (glint * glintFresnel * u_sunIntensity * 3.2 * u_sunDisc);

      // Whitecaps where the surface is pinched at a crest, torn into lace by the noise.
      float lace = detailA.a * 0.6 + detailB.b * 0.4;
      float cap = smoothstep(0.3, 0.56, squeeze) * smoothstep(0.4, 0.62, lace) * u_foam * (1.0 - far);

      // The hull: disturbed water at the waterline and the shade the hull throws on it.
      float fromHull = length(vWorld.xz - u_buoyPos);
      float ring = (1.0 - smoothstep(u_buoyRadius, u_buoyRadius + 0.24, fromHull)) * smoothstep(0.5, 0.74, detailB.a * 0.5 + detailC.b * 0.5);
      float foam = clamp(cap + ring * 0.42, 0.0, 1.0);
      vec3 foamColor = (u_skyHorizon * 0.55 + u_skyZenith * 0.25) * u_skyBrightness + u_sunColor * (max(dot(normal, light), 0.0) * u_sunIntensity * 0.5);
      color = mix(color, foamColor, foam);

      float shade = smoothstep(u_buoyRadius * 0.55, u_buoyRadius * 2.4, length(vWorld.xz - u_buoyPos + light.xz * 1.0));
      color *= 0.6 + 0.4 * shade;
    } else {
      // Seen from below: a bright window straight up, the deep mirrored everywhere else.
      vec3 below = -normal;
      float up = max(dot(view, below), 0.0);
      float window = smoothstep(0.6, 0.8, up);
      vec3 deepLook = u_deep * 2.4 + u_scatter * 0.4;
      vec3 skyLook = (u_skyHorizon * 0.6 + u_skyZenith * 0.4) * u_skyBrightness * 1.1 + u_scatter * 0.5;
      float shimmer = detailA.b * 0.5 + detailB.b * 0.5;
      color = mix(deepLook, skyLook * (0.7 + 0.6 * shimmer), window);
    }

    // What lies between the eye and the surface. In air the sea fades into the sky that stands
    // behind it, so the far water and the horizon are one colour; under water it fades into the deep.
    float thickness = dist * u_fogDensity;
    float veil = 1.0 - exp(-thickness * thickness);
    vec3 behind = skyGradient(normalize(vec3(-view.x, 0.012, -view.z)));
    color = mix(color, mix(behind, u_fogColor, u_underwater), clamp(veil, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function buildDisc() {
  const positions = new Float32Array((RINGS * SEGMENTS + 1) * 3);
  let offset = 3; // vertex 0 is the centre
  for (let ring = 0; ring < RINGS; ring++) {
    const radius = INNER_RADIUS * Math.pow(RING_GROWTH, ring);
    // Every other ring is turned by half a step, so the triangles do not line up into spokes.
    const turn = (ring % 2) * (Math.PI / SEGMENTS);
    for (let segment = 0; segment < SEGMENTS; segment++) {
      const angle = (segment / SEGMENTS) * Math.PI * 2 + turn;
      positions[offset++] = Math.cos(angle) * radius;
      positions[offset++] = 0;
      positions[offset++] = Math.sin(angle) * radius;
    }
  }
  const indices = [];
  for (let segment = 0; segment < SEGMENTS; segment++) {
    indices.push(0, 1 + ((segment + 1) % SEGMENTS), 1 + segment);
  }
  for (let ring = 0; ring < RINGS - 1; ring++) {
    const inner = 1 + ring * SEGMENTS;
    const outer = inner + SEGMENTS;
    for (let segment = 0; segment < SEGMENTS; segment++) {
      const next = (segment + 1) % SEGMENTS;
      indices.push(inner + segment, inner + next, outer + segment);
      indices.push(inner + next, outer + next, outer + segment);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * A noise that repeats without a seam: the fine structure of the water.
 * Red and green hold its slope, blue its height, alpha a second, coarser field for foam.
 */
function buildDetailTexture(size = 256) {
  let state = 20260527;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  function octave(period) {
    const gradients = new Float32Array(period * period * 2);
    for (let i = 0; i < period * period; i++) {
      const angle = random() * Math.PI * 2;
      gradients[i * 2] = Math.cos(angle);
      gradients[i * 2 + 1] = Math.sin(angle);
    }
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return (u, v) => {
      const x = u * period;
      const y = v * period;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      const corner = (ix, iy, dx, dy) => {
        const index = (((iy % period) + period) % period) * period + (((ix % period) + period) % period);
        return gradients[index * 2] * dx + gradients[index * 2 + 1] * dy;
      };
      const top = corner(x0, y0, fx, fy) + (corner(x0 + 1, y0, fx - 1, fy) - corner(x0, y0, fx, fy)) * fade(fx);
      const bottom =
        corner(x0, y0 + 1, fx, fy - 1) + (corner(x0 + 1, y0 + 1, fx - 1, fy - 1) - corner(x0, y0 + 1, fx, fy - 1)) * fade(fx);
      return top + (bottom - top) * fade(fy);
    };
  }

  const fineOctaves = [octave(6), octave(12), octave(24), octave(48)];
  const coarseOctaves = [octave(3), octave(7), octave(15)];
  const height = new Float32Array(size * size);
  const coarse = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let value = 0;
      let weight = 0.5;
      for (const noise of fineOctaves) {
        // Folding the noise gives the sharp little crests of wind ripples.
        value += (1 - Math.abs(noise(u, v)) * 2.2) * weight;
        weight *= 0.55;
      }
      height[y * size + x] = value;
      let broad = 0;
      weight = 0.55;
      for (const noise of coarseOctaves) {
        broad += noise(u, v) * weight;
        weight *= 0.5;
      }
      coarse[y * size + x] = broad;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const up = ((y - 1 + size) % size) * size;
    const down = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const left = (x - 1 + size) % size;
      const right = (x + 1) % size;
      const slopeX = (height[y * size + right] - height[y * size + left]) * strength;
      const slopeY = (height[down + x] - height[up + x]) * strength;
      const index = (y * size + x) * 4;
      data[index] = Math.max(0, Math.min(255, Math.round((slopeX * 0.5 + 0.5) * 255)));
      data[index + 1] = Math.max(0, Math.min(255, Math.round((slopeY * 0.5 + 0.5) * 255)));
      data[index + 2] = Math.max(0, Math.min(255, Math.round((height[y * size + x] * 0.5 + 0.5) * 255)));
      data[index + 3] = Math.max(0, Math.min(255, Math.round((coarse[y * size + x] * 0.9 + 0.5) * 255)));
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // Seen at a shallow angle, as the sea always is, the detail needs this to stay crisp.
  texture.anisotropy = 8;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createOceanSurface(initialPhysics = {}, skyUniforms = {}) {
  const geometry = buildDisc();
  const detail = buildDetailTexture();

  const waveA = [];
  const waveB = [];
  for (let i = 0; i < WAVE_COUNT; i++) {
    waveA.push(new THREE.Vector3(1, 0, 0.1));
    waveB.push(new THREE.Vector2(0, 1));
  }

  const uniforms = {
    ...skyUniforms,
    u_time: { value: 0 },
    u_waveTime: { value: 0 },
    u_height: { value: initialPhysics.waveHeightMult || 1.0 },
    u_choppiness: { value: 0.85 },
    u_ringStep: { value: RING_GROWTH - 1 },
    u_waveA: { value: waveA },
    u_waveB: { value: waveB },
    u_detail: { value: detail },
    u_deep: { value: new THREE.Color(0.006, 0.03, 0.055) },
    u_scatter: { value: new THREE.Color(0.02, 0.2, 0.24) },
    u_sunIntensity: { value: 1.0 },
    u_foam: { value: 0.5 },
    u_buoyPos: { value: new THREE.Vector2(0, 0) },
    u_buoyRadius: { value: 1.25 },
    u_fogColor: { value: new THREE.Color(0.6, 0.7, 0.8) },
    u_fogDensity: { value: 0.001 },
    u_underwater: { value: 0 },
    u_hullHole: { value: 0.8 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    side: THREE.DoubleSide,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'oceanSurfaceMesh';
  mesh.frustumCulled = false;

  // The table as the processor sees it: direction, wavenumber, amplitude and frequency of each wave.
  const table = [];
  let swellBearing = 250;
  let calm = 0; // 0 open water, 1 close pack: ice takes the short waves out of the sea
  function rebuildTable() {
    table.length = 0;
    [...SWELL, ...RIPPLE].forEach(([wavelength, amplitude, offset], index) => {
      const bearing = THREE.MathUtils.degToRad(swellBearing + offset);
      const k = (2 * Math.PI) / wavelength;
      const shortness = index < SWELL.length ? Math.max(0, (index - 1) / (SWELL.length - 1)) : 1;
      const damped = amplitude * (1 - calm * 0.75 * shortness);
      const entry = {
        dx: Math.sin(bearing),
        dz: -Math.cos(bearing),
        k,
        amplitude: damped,
        omega: Math.sqrt(GRAVITY * k),
      };
      table.push(entry);
      waveA[index].set(entry.dx, entry.dz, k);
      waveB[index].set(damped, entry.omega);
    });
  }
  rebuildTable();

  let waveTime = 0;
  let speed = initialPhysics.waveSpeedMult || 1.0;
  let regionHeight = initialPhysics.waveHeightMult || 1.0;
  let sceneState = 1.0;
  let regionFoam = initialPhysics.foamIntensity !== undefined ? initialPhysics.foamIntensity : 0.8;
  let sceneFoam = 0.5;

  const scratch = { y: 0, slopeX: 0, slopeZ: 0, shiftX: 0, shiftZ: 0 };

  /**
   * Height, slope and sideways shift of the drawn surface over a point of the world.
   * The waves push water sideways as well as up, so the point is first walked back to where its
   * water rests; three passes are enough for the gentle waves used here.
   */
  function sample(x, z, target = scratch) {
    const height = uniforms.u_height.value;
    const chop = uniforms.u_choppiness.value;
    let restX = x;
    let restZ = z;
    for (let pass = 0; pass < 3; pass++) {
      let shiftX = 0;
      let shiftZ = 0;
      for (let i = 0; i < SWELL.length; i++) {
        const wave = table[i];
        const push = chop * wave.amplitude * height * Math.sin(wave.k * (wave.dx * restX + wave.dz * restZ) - wave.omega * waveTime);
        shiftX -= wave.dx * push;
        shiftZ -= wave.dz * push;
      }
      restX = x - shiftX;
      restZ = z - shiftZ;
    }
    let y = 0;
    let slopeX = 0;
    let slopeZ = 0;
    for (let i = 0; i < SWELL.length; i++) {
      const wave = table[i];
      const phase = wave.k * (wave.dx * restX + wave.dz * restZ) - wave.omega * waveTime;
      const amplitude = wave.amplitude * height;
      y += amplitude * Math.cos(phase);
      const steepness = -amplitude * wave.k * Math.sin(phase);
      slopeX += steepness * wave.dx;
      slopeZ += steepness * wave.dz;
    }
    target.y = y;
    target.slopeX = slopeX;
    target.slopeZ = slopeZ;
    // How far the water at this point stands from where it rests: what a floating thing rides.
    target.shiftX = x - restX;
    target.shiftZ = z - restZ;
    return target;
  }

  return {
    mesh,
    material,
    sample,
    getWaveHeight: (x, z) => sample(x, z, scratch).y,

    /** Colours, light and sea state of a composed scene (scenePresets.js). */
    applyScene(scene) {
      uniforms.u_deep.value.copy(scene.sea.deep);
      uniforms.u_scatter.value.copy(scene.sea.scatter);
      uniforms.u_sunIntensity.value = Math.min(1.6, scene.lightIntensity);
      uniforms.u_fogColor.value.copy(scene.fog.color);
      uniforms.u_fogDensity.value = scene.fog.density;
      sceneState = scene.sea.state;
      sceneFoam = scene.sea.foam;
      swellBearing = scene.sea.swellBearingDeg;
      calm = THREE.MathUtils.clamp((scene.ice.cover - 0.25) / 0.75, 0, 1);
      rebuildTable();
    },

    /** Keep the fine rings under the point the camera looks at. */
    follow(x, z) {
      mesh.position.x = x;
      mesh.position.z = z;
    },

    /** Air or water between the eye and the surface. */
    setMedium(color, density, underwater) {
      uniforms.u_fogColor.value.copy(color);
      uniforms.u_fogDensity.value = density;
      uniforms.u_underwater.value = underwater;
    },

    setSkyTexture() {},
    setFlowDirection() {},

    setRegionPhysics(physics) {
      if (physics.waveHeightMult !== undefined) regionHeight = physics.waveHeightMult;
      if (physics.waveSpeedMult !== undefined) speed = physics.waveSpeedMult;
      if (physics.foamIntensity !== undefined) regionFoam = physics.foamIntensity;
    },

    /** The slider in the settings: it replaces the height the region starts from. */
    setWaveHeightScale(scale) {
      regionHeight = scale;
    },

    setFoamIntensity(value) {
      regionFoam = value;
    },

    update(time, delta = 0.016) {
      uniforms.u_time.value = time;
      const ease = Math.min(1, delta * 2.5);
      const wantedHeight = regionHeight * sceneState * 0.8;
      uniforms.u_height.value += (wantedHeight - uniforms.u_height.value) * ease;
      uniforms.u_foam.value += (regionFoam * sceneFoam - uniforms.u_foam.value) * ease;
      // The phase is integrated, so a change of speed never makes the sea jump.
      waveTime += delta * speed * 0.9;
      uniforms.u_waveTime.value = waveTime;
    },

    dispose() {
      geometry.dispose();
      material.dispose();
      detail.dispose();
    },
  };
}
