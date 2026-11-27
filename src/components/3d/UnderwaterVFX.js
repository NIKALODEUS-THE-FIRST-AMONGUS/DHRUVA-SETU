import * as THREE from 'three';

/**
 * What hangs in the water: marine snow, and here and there a krill.
 *
 * Marine snow is the fine debris that sinks through every sea; it is what makes water look like
 * water when a lens moves through it. The specks are placed and moved by the graphics chip in a
 * volume that follows the camera, so there is some around the lens at any depth, down to the sea
 * floor, at no cost to the processor.
 */

const SPECKS = 2600;

const VERTEX = /* glsl */ `
  attribute vec3 a_seed;
  attribute vec2 a_trait; // x: size, y: kind and phase
  uniform float u_time;
  uniform vec3 u_box;
  uniform vec3 u_carried; // how far the water has carried the specks so far, in scene units
  uniform float u_pixels; // height of the picture in pixels
  varying float vAlpha;
  varying float vKrill;

  void main() {
    float krill = step(0.955, a_trait.y);
    vec3 wander = vec3(
      sin(u_time * (0.21 + a_trait.x * 0.2) + a_trait.y * 40.0),
      sin(u_time * (0.17 + a_trait.x * 0.15) + a_trait.y * 71.0),
      cos(u_time * (0.19 + a_trait.x * 0.2) + a_trait.y * 23.0)
    ) * mix(0.35, 1.6, krill);
    vec3 travelled = a_seed * u_box + u_carried * mix(1.0, 0.4, krill) + wander;
    vec3 fromCamera = mod(travelled - cameraPosition + 0.5 * u_box, u_box) - 0.5 * u_box;
    vec3 world = cameraPosition + fromCamera;
    vec4 viewPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * viewPosition;

    float distance = -viewPosition.z;
    float size = mix(0.035 + 0.05 * a_trait.x, 0.3, krill);
    gl_PointSize = clamp(size * projectionMatrix[1][1] * u_pixels * 0.5 / max(distance, 0.1), 1.0, 9.0);

    float rim = 1.0 - smoothstep(0.36, 0.5, length(fromCamera) / u_box.x);
    float lens = smoothstep(0.6, 2.2, distance);
    // Nothing floats above the sea.
    float wet = 1.0 - smoothstep(-1.6, -0.4, world.y);
    vAlpha = rim * lens * wet * mix(0.5, 0.75, krill);
    vKrill = krill;
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 u_light;
  varying float vAlpha;
  varying float vKrill;

  void main() {
    float fromCentre = length(gl_PointCoord - 0.5) * 2.0;
    float alpha = (1.0 - smoothstep(0.35, 1.0, fromCentre)) * vAlpha;
    if (alpha < 0.01) discard;
    vec3 color = mix(u_light, u_light * vec3(1.25, 0.72, 0.55), vKrill);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createUnderwaterVFX() {
  const group = new THREE.Group();
  group.name = 'inTheWater';

  const seeds = new Float32Array(SPECKS * 3);
  const traits = new Float32Array(SPECKS * 2);
  for (let i = 0; i < SPECKS; i++) {
    seeds[i * 3] = Math.random();
    seeds[i * 3 + 1] = Math.random();
    seeds[i * 3 + 2] = Math.random();
    traits[i * 2] = Math.random();
    traits[i * 2 + 1] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  // The positions are made in the shader; this attribute only tells the renderer how many points there are.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPECKS * 3), 3));
  geometry.setAttribute('a_seed', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('a_trait', new THREE.BufferAttribute(traits, 2));

  const uniforms = {
    u_time: { value: 0 },
    u_box: { value: new THREE.Vector3(60, 44, 60) },
    u_carried: { value: new THREE.Vector3(0, 0, 0) },
    u_pixels: { value: 864 },
    u_light: { value: new THREE.Color(0.55, 0.72, 0.78) },
  };

  const specks = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  specks.name = 'marineSnow';
  specks.frustumCulled = false;
  specks.renderOrder = 15;
  group.add(specks);

  const drawn = new THREE.Vector4();

  return {
    group,

    /** Light that reaches the specks: the colour of the water, a little brighter. */
    setLight: (color, strength = 1) => {
      uniforms.u_light.value.copy(color).multiplyScalar(strength);
    },

    /**
     * @param current  the current model's answer; x and z are metres per second
     * @param renderer for the size of the picture
     * @param below    whether the lens is under the surface (nothing is drawn when it is not)
     */
    update: (time, delta = 0.016, buoyPos = null, current = null, renderer = null, below = true) => {
      specks.visible = below;
      if (!below) return;
      uniforms.u_time.value = time;
      // The drift is added up frame by frame, so a change of current never makes the specks jump.
      const step = Math.min(0.1, Math.max(0, delta));
      const carried = uniforms.u_carried.value;
      if (current) {
        carried.x += current.x * 7.8125 * step;
        carried.z += current.z * 7.8125 * step;
      }
      carried.y -= 0.12 * step;
      if (renderer) {
        // Height of the drawn picture: on a slow machine a share of the buffer only.
        renderer.getViewport(drawn);
        uniforms.u_pixels.value = drawn.w * renderer.getPixelRatio();
      }
    },

    dispose: () => {
      geometry.dispose();
      specks.material.dispose();
    },
  };
}
