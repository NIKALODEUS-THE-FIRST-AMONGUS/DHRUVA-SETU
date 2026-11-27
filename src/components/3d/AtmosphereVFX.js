import * as THREE from 'three';

/**
 * Falling snow.
 *
 * Every flake is placed and moved by the graphics chip: the processor sends two numbers a frame (the
 * time and the wind) instead of rewriting thousands of positions. A flake is drawn as the short streak
 * it leaves while the shutter is open, so wind-driven snow smears the way it does on film instead of
 * flickering as dots. The volume of flakes follows the camera, so there is always snow in front of
 * the lens and never a visible edge to it.
 *
 * Cloud, stars and the aurora are part of the sky (SkyVFX.js).
 */

const FLAKES = 6500;

const VERTEX = /* glsl */ `
  attribute vec3 a_seed;   // where the flake starts inside the volume, 0..1 on each axis
  attribute vec2 a_trait;  // x: size and fall speed of this flake, y: its place in the queue
  uniform float u_time;
  uniform vec3 u_blown;    // how far the wind has carried the flakes so far
  uniform float u_fallen;  // how far a flake of middle weight has fallen so far
  uniform vec3 u_box;      // size of the volume that follows the camera
  uniform vec3 u_wind;     // scene units per second
  uniform float u_fall;    // scene units per second
  uniform float u_size;    // radius of a flake in scene units
  uniform float u_rate;    // share of the flakes that are falling
  uniform float u_shutter; // seconds the shutter stays open
  uniform vec2 u_viewport; // the drawn picture, pixels
  varying vec2 vCorner;
  varying float vAlpha;
  varying float vStretch;

  void main() {
    vec3 velocity = vec3(u_wind.x, -u_fall * (0.7 + 0.6 * a_trait.x), u_wind.z);
    vec3 sway = vec3(
      sin(u_time * (0.7 + a_trait.x) + a_trait.y * 6.283),
      0.0,
      cos(u_time * (0.6 + a_trait.x * 0.7) + a_trait.y * 4.1)
    ) * 0.3;
    vec3 travelled = a_seed * u_box + u_blown + sway;
    travelled.y -= u_fallen * (0.7 + 0.6 * a_trait.x);
    // The volume wraps around the camera: a flake that leaves on one side comes in on the other.
    vec3 fromCamera = mod(travelled - cameraPosition + 0.5 * u_box, u_box) - 0.5 * u_box;
    vec3 head = cameraPosition + fromCamera;
    vec3 tail = head - velocity * u_shutter;

    vec4 headClip = projectionMatrix * viewMatrix * vec4(head, 1.0);
    vec4 tailClip = projectionMatrix * viewMatrix * vec4(tail, 1.0);

    float alive = step(a_trait.y, u_rate);
    if (alive < 0.5 || headClip.w < 0.12 || tailClip.w < 0.12) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vCorner = vec2(0.0);
      vAlpha = 0.0;
      vStretch = 0.0;
      return;
    }

    vec2 halfViewport = u_viewport * 0.5;
    vec2 headPixel = headClip.xy / headClip.w * halfViewport;
    vec2 tailPixel = tailClip.xy / tailClip.w * halfViewport;
    vec2 streak = headPixel - tailPixel;
    float streakLength = length(streak);
    vec2 along = streakLength > 0.001 ? streak / streakLength : vec2(0.0, 1.0);
    vec2 across = vec2(-along.y, along.x);

    float radius = u_size * (0.55 + 0.9 * a_trait.x) * projectionMatrix[1][1] * halfViewport.y / headClip.w;
    radius = clamp(radius, 0.8, 3.2);
    float halfLength = min(streakLength * 0.5, 9.0 + 6.0 * a_trait.x) + radius;

    vec2 centre = (headPixel + tailPixel) * 0.5;
    vec2 pixel = centre + along * (position.y * halfLength) + across * (position.x * radius);
    gl_Position = vec4(pixel / halfViewport * headClip.w, headClip.z, headClip.w);

    vCorner = position.xy;
    vStretch = (halfLength - radius) / radius;

    float distanceFade = 1.0 - smoothstep(0.34, 0.5, length(fromCamera) / max(u_box.x, u_box.z));
    float lensFade = smoothstep(1.6, 4.5, headClip.w);
    float seaFade = smoothstep(-0.3, 0.4, head.y);
    // The light of one flake is spread over its streak: the longer the streak, the fainter it is.
    float spread = radius / halfLength;
    vAlpha = distanceFade * lensFade * seaFade * mix(1.0, spread, 0.7);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 u_color;
  uniform float u_opacity;
  varying vec2 vCorner;
  varying float vAlpha;
  varying float vStretch;

  void main() {
    // A capsule: round at both ends, straight in between.
    float alongEnd = max(abs(vCorner.y) * (1.0 + vStretch) - vStretch, 0.0);
    float fromAxis = length(vec2(vCorner.x, alongEnd));
    float alpha = (1.0 - smoothstep(0.25, 1.0, fromAxis)) * vAlpha * u_opacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(u_color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// How hard each season can snow when the scene of the day says nothing else.
const SEASON_RATE = { summer: 0.0, spring: 0.12, autumn: 0.75, winter: 0.06 };

export function createAtmosphere() {
  const group = new THREE.Group();
  group.name = 'atmosphere';

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  const seeds = new Float32Array(FLAKES * 3);
  const traits = new Float32Array(FLAKES * 2);
  for (let i = 0; i < FLAKES; i++) {
    seeds[i * 3] = Math.random();
    seeds[i * 3 + 1] = Math.random();
    seeds[i * 3 + 2] = Math.random();
    traits[i * 2] = Math.random();
    // The place in the queue is the index itself, so a light fall draws only the first instances.
    traits[i * 2 + 1] = i / FLAKES;
  }
  geometry.setAttribute('a_seed', new THREE.InstancedBufferAttribute(seeds, 3));
  geometry.setAttribute('a_trait', new THREE.InstancedBufferAttribute(traits, 2));
  geometry.instanceCount = 0;

  const uniforms = {
    u_time: { value: 0 },
    u_blown: { value: new THREE.Vector3(0, 0, 0) },
    u_fallen: { value: 0 },
    u_box: { value: new THREE.Vector3(46, 30, 46) },
    u_wind: { value: new THREE.Vector3(-4, 0, 1) },
    u_fall: { value: 5.5 },
    u_size: { value: 0.03 },
    u_rate: { value: 0 },
    u_shutter: { value: 1 / 60 },
    u_viewport: { value: new THREE.Vector2(1280, 720) },
    u_color: { value: new THREE.Color(0.9, 0.93, 0.97) },
    u_opacity: { value: 0.85 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: false,
    // The streak is built in the plane of the screen and may come out wound either way.
    side: THREE.DoubleSide,
  });

  const snow = new THREE.Mesh(geometry, material);
  snow.name = 'snowfall';
  snow.frustumCulled = false;
  snow.renderOrder = 20;
  snow.visible = false;
  group.add(snow);

  let targetRate = 0;
  let lastTime = null;
  let sceneSet = false;
  const drawn = new THREE.Vector4();

  return {
    group,

    /** Used when the visitor changes the season by hand and no scene has been composed yet. */
    setSeason: (season) => {
      if (!sceneSet) targetRate = SEASON_RATE[season] !== undefined ? SEASON_RATE[season] : 0;
    },

    /** Snowfall and the light on it, from the scene of the day (scenePresets.js). */
    applyScene: (scene) => {
      sceneSet = true;
      targetRate = scene.snow.rate;
      // A flake is white: it shows lighter than the sea and the far ice it falls in front of.
      const sky = scene.sky.horizon.clone().multiplyScalar(scene.sky.brightness * 1.75);
      const direct = scene.lightColor.clone().multiplyScalar(Math.min(1.0, scene.lightIntensity) * 0.35);
      uniforms.u_color.value.copy(sky).add(direct);
      if (!scene.night) {
        const colour = uniforms.u_color.value;
        colour.r = Math.max(colour.r, 0.62);
        colour.g = Math.max(colour.g, 0.66);
        colour.b = Math.max(colour.b, 0.7);
      }
      uniforms.u_opacity.value = scene.night ? 0.6 : 0.85;
    },

    /** Wind in metres per second, as the current model gives it; 7.8 scene units are one metre. */
    setWind: (xMetresPerSecond, zMetresPerSecond) => {
      // A third of the wind: the flakes nearest the lens would otherwise cross the frame in two frames.
      const scale = 7.8125 * 0.24;
      uniforms.u_wind.value.set(xMetresPerSecond * scale, 0, zMetresPerSecond * scale);
    },

    update: (time, renderer = null) => {
      // Wind and fall are added up frame by frame, so a change of wind never makes the snow jump.
      const step = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
      lastTime = time;
      uniforms.u_blown.value.addScaledVector(uniforms.u_wind.value, step);
      uniforms.u_fallen.value += uniforms.u_fall.value * step;
      uniforms.u_time.value = time;
      uniforms.u_rate.value += (targetRate - uniforms.u_rate.value) * 0.03;
      const rate = uniforms.u_rate.value;
      snow.visible = rate > 0.004;
      geometry.instanceCount = snow.visible ? Math.min(FLAKES, Math.ceil(FLAKES * rate) + 1) : 0;
      if (renderer) {
        // The part of the drawing buffer that is drawn: on a slow machine a share of it only
        // (PostProcessingVFX.js).
        renderer.getViewport(drawn);
        uniforms.u_viewport.value.set(drawn.z, drawn.w).multiplyScalar(renderer.getPixelRatio());
      }
    },

    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
