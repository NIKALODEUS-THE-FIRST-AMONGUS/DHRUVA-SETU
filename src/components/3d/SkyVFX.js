import * as THREE from 'three';

/**
 * The sky: one dome, one shader.
 *
 * A gradient from the horizon to the zenith, the glow and disc of the sun, a deck of cloud, and at
 * night stars and an aurora. The same colour function is given to the sea (SKY_GLSL) so that the
 * water reflects exactly the sky that stands above it.
 */

/** Uniforms shared by the dome and by anything that reflects the sky. */
export function createSkyUniforms() {
  return {
    u_skyZenith: { value: new THREE.Color(0.11, 0.27, 0.52) },
    u_skyHorizon: { value: new THREE.Color(0.62, 0.76, 0.88) },
    u_skyGlow: { value: new THREE.Color(1.0, 0.6, 0.3) },
    u_skyBrightness: { value: 1.0 },
    u_sunDir: { value: new THREE.Vector3(0.3, 0.2, -0.9).normalize() },
    u_sunColor: { value: new THREE.Color(1, 0.95, 0.88) },
    u_sunDisc: { value: 1.0 },
    u_haze: { value: 0.3 },
    u_cloud: { value: 0.2 },
    u_stars: { value: 0.0 },
    u_aurora: { value: 0.0 },
    u_skyTime: { value: 0.0 },
  };
}

/** Colour of the sky in a direction, without cloud, stars or the disc: what a wave reflects. */
export const SKY_GLSL = /* glsl */ `
  uniform vec3 u_skyZenith;
  uniform vec3 u_skyHorizon;
  uniform vec3 u_skyGlow;
  uniform float u_skyBrightness;
  uniform vec3 u_sunDir;
  uniform vec3 u_sunColor;
  uniform float u_sunDisc;
  uniform float u_haze;
  uniform float u_cloud;

  vec3 skyGradient(vec3 dir) {
    float up = clamp(dir.y, 0.0, 1.0);
    // The horizon band is wide in haze and thin in clear air.
    float band = pow(1.0 - up, mix(6.0, 2.2, u_haze));
    vec3 color = mix(u_skyZenith, u_skyHorizon, band);

    // Light scattered forward around the sun, strongest along the horizon under it.
    float toSun = max(dot(dir, u_sunDir), 0.0);
    float low = pow(1.0 - up, 3.0);
    color += u_skyGlow * (pow(toSun, 6.0) * 0.55 + pow(toSun, 2.0) * 0.18) * (0.35 + low);
    color += u_sunColor * pow(toSun, 48.0) * 0.35 * u_sunDisc;
    return color * u_skyBrightness;
  }
`;

const DOME_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    vec4 viewPosition = viewMatrix * vec4(cameraPosition + position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_Position.z = gl_Position.w * 0.99999;
  }
`;

const DOME_FRAGMENT = /* glsl */ `
  precision highp float;
  ${SKY_GLSL}
  uniform float u_stars;
  uniform float u_aurora;
  uniform float u_skyTime;
  uniform vec3 u_seaColor;
  varying vec3 vDirection;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p = p * 2.03 + vec2(17.1, 9.2);
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vDirection);
    vec3 color = skyGradient(dir);

    if (dir.y > 0.0) {
      // Cloud deck: the direction is carried to a flat layer overhead, so cloud thins out to the horizon.
      vec2 cloudUv = dir.xz / (dir.y + 0.12) * 0.75 + vec2(u_skyTime * 0.004, u_skyTime * 0.0015);
      float cover = fbm(cloudUv) * 0.75 + fbm(cloudUv * 2.7 + 4.0) * 0.25;
      float density = smoothstep(1.0 - u_cloud * 1.05, 1.18 - u_cloud * 0.72, cover + 0.22);
      density *= smoothstep(0.0, 0.10, dir.y);
      float toSun = max(dot(dir, u_sunDir), 0.0);
      vec3 cloudLit = mix(u_skyHorizon * 1.05, u_sunColor, 0.25 + 0.5 * pow(toSun, 3.0)) * u_skyBrightness;
      vec3 cloudShade = mix(u_skyZenith, u_skyHorizon, 0.55) * 0.62 * u_skyBrightness;
      vec3 cloudColor = mix(cloudLit, cloudShade, smoothstep(0.25, 0.95, density));
      color = mix(color, cloudColor, density * 0.92);

      // The disc of the sun, dimmed by whatever cloud stands in front of it.
      float disc = smoothstep(0.99962, 0.99984, dot(dir, u_sunDir));
      color += u_sunColor * disc * 14.0 * u_sunDisc * (1.0 - density * 0.96);

      if (u_stars > 0.001) {
        vec2 starUv = dir.xz / (dir.y + 0.25) * 90.0;
        vec2 cell = floor(starUv);
        float seed = hash(cell);
        vec2 offset = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
        float star = smoothstep(0.09, 0.0, length(fract(starUv) - 0.5 - offset * 0.6));
        star *= step(0.93, seed) * (0.5 + 0.5 * sin(u_skyTime * (1.0 + seed * 3.0) + seed * 40.0));
        color += vec3(0.85, 0.9, 1.0) * star * u_stars * (1.0 - density) * smoothstep(0.02, 0.3, dir.y);
      }

      if (u_aurora > 0.001) {
        // Curtains: bands that follow a slow curve across the sky and fade with height.
        float along = atan(dir.x, -dir.z);
        float curtain = fbm(vec2(along * 3.0 + u_skyTime * 0.02, u_skyTime * 0.015));
        float height = dir.y - (0.22 + 0.16 * curtain);
        float band = exp(-height * height * 60.0) * smoothstep(0.35, 0.75, fbm(vec2(along * 9.0 - u_skyTime * 0.05, 2.0)));
        float rays = 0.6 + 0.4 * noise(vec2(along * 60.0, u_skyTime * 0.2));
        vec3 green = vec3(0.16, 0.95, 0.5);
        vec3 violet = vec3(0.45, 0.2, 0.75);
        color += mix(green, violet, smoothstep(0.0, 0.25, height + 0.08)) * band * rays * u_aurora * 0.55 * (1.0 - density);
      }
    } else {
      // Below the horizon the dome is the colour of deep water, so nothing bright shows under the sea.
      color = mix(color, u_seaColor, smoothstep(0.0, -0.06, dir.y));
    }

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSky() {
  const uniforms = createSkyUniforms();
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, u_seaColor: { value: new THREE.Color(0.01, 0.03, 0.05) } },
    vertexShader: DOME_VERTEX,
    fragmentShader: DOME_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material);
  mesh.name = 'skyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  // A small copy of the sky, used once per scene to light the hull and the ice by reflection.
  const environmentScene = new THREE.Scene();
  const environmentDome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material);
  environmentDome.frustumCulled = false;
  environmentScene.add(environmentDome);

  let pmrem = null;
  let environmentTarget = null;

  return {
    mesh,
    uniforms,

    /** Take the colours of a composed scene (scenePresets.js). */
    apply(scene) {
      uniforms.u_skyZenith.value.copy(scene.sky.zenith);
      uniforms.u_skyHorizon.value.copy(scene.sky.horizon);
      uniforms.u_skyGlow.value.copy(scene.sky.horizonGlow);
      uniforms.u_skyBrightness.value = scene.sky.brightness;
      uniforms.u_sunDir.value.copy(scene.night ? scene.lightDirection : scene.sunDirection);
      uniforms.u_sunColor.value.copy(scene.lightColor);
      uniforms.u_sunDisc.value = scene.night ? 0.35 : scene.sky.sunDisc;
      uniforms.u_haze.value = scene.sky.haze;
      uniforms.u_cloud.value = scene.sky.cloud;
      uniforms.u_stars.value = scene.sky.stars;
      uniforms.u_aurora.value = scene.sky.aurora;
      material.uniforms.u_seaColor.value.copy(scene.sea.deep);
    },

    /** The sky as a light: a filtered cube for reflections on the hull, the pod and the ice. */
    buildEnvironment(renderer) {
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      if (environmentTarget) environmentTarget.dispose();
      const discBefore = uniforms.u_sunDisc.value;
      // Without the disc: the direct light already stands for it, and a disc in the cube makes fireflies.
      uniforms.u_sunDisc.value = 0.0;
      environmentTarget = pmrem.fromScene(environmentScene, 0.04, 0.1, 100);
      uniforms.u_sunDisc.value = discBefore;
      return environmentTarget.texture;
    },

    update(time) {
      uniforms.u_skyTime.value = time;
    },

    dispose() {
      if (environmentTarget) environmentTarget.dispose();
      if (pmrem) pmrem.dispose();
      mesh.geometry.dispose();
      environmentDome.geometry.dispose();
      material.dispose();
    },
  };
}
