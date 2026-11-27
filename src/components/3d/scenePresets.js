import * as THREE from 'three';

/**
 * The scene of the ocean that a visit opens on.
 *
 * Every load draws one seed. From the seed and the season come the height and bearing of the sun, the
 * haze, the cloud, the sea state, the ice cover and the snow, each within what that season can show at
 * 68° south. The same seed gives the same scene, so a scene can be shared with `?seed=` in the address.
 * Nothing here is a measurement: it is the weather of a simulation.
 */

export function mulberry32(seedValue) {
  let state = (Math.abs(Math.floor(seedValue)) || 123456789) >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const range = (random, low, high) => low + (high - low) * random();
const pick = (random, list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * The looks a season can take. Numbers are ranges; the seed picks inside them.
 * Sun elevation is in degrees above the horizon; negative is below it.
 */
const LOOKS = {
  summer: [
    {
      id: 'low_sun',
      title: 'Low sun',
      sunElevation: [5, 11],
      haze: [0.35, 0.6],
      cloud: [0.05, 0.3],
      sea: [0.75, 1.15],
      ice: [0.25, 0.6],
      snow: [0, 0],
      warmth: 1.0,
    },
    {
      id: 'clear_day',
      title: 'Clear cold day',
      sunElevation: [17, 27],
      haze: [0.12, 0.3],
      cloud: [0.0, 0.2],
      sea: [0.6, 1.0],
      ice: [0.3, 0.7],
      snow: [0, 0],
      warmth: 0.35,
    },
    {
      id: 'high_overcast',
      title: 'High overcast',
      sunElevation: [12, 22],
      haze: [0.5, 0.75],
      cloud: [0.75, 0.95],
      sea: [0.7, 1.1],
      ice: [0.3, 0.7],
      snow: [0.0, 0.15],
      warmth: 0.1,
    },
  ],
  spring: [
    {
      id: 'broken_cloud',
      title: 'Broken cloud',
      sunElevation: [10, 20],
      haze: [0.3, 0.5],
      cloud: [0.4, 0.7],
      sea: [0.8, 1.2],
      ice: [0.45, 0.85],
      snow: [0.0, 0.1],
      warmth: 0.45,
    },
    {
      id: 'sleet',
      title: 'Sleet',
      sunElevation: [8, 16],
      haze: [0.65, 0.85],
      cloud: [0.85, 1.0],
      sea: [0.9, 1.3],
      ice: [0.4, 0.8],
      snow: [0.25, 0.5],
      warmth: 0.05,
    },
  ],
  autumn: [
    {
      id: 'blizzard',
      title: 'Blizzard',
      sunElevation: [4, 10],
      haze: [0.85, 1.0],
      cloud: [0.95, 1.0],
      sea: [1.25, 1.7],
      ice: [0.3, 0.6],
      snow: [0.75, 1.0],
      warmth: 0.0,
    },
    {
      id: 'freeze_up',
      title: 'Freeze-up, low sky',
      sunElevation: [3, 8],
      haze: [0.55, 0.8],
      cloud: [0.6, 0.9],
      sea: [0.9, 1.3],
      ice: [0.55, 0.95],
      snow: [0.3, 0.6],
      warmth: 0.25,
    },
  ],
  winter: [
    {
      id: 'polar_night',
      title: 'Polar night, aurora',
      sunElevation: [-16, -10],
      haze: [0.15, 0.35],
      cloud: [0.0, 0.25],
      sea: [0.6, 1.0],
      ice: [0.6, 1.0],
      snow: [0.0, 0.1],
      warmth: 0.0,
    },
    {
      id: 'noon_twilight',
      title: 'Noon twilight',
      sunElevation: [-5, -1.5],
      haze: [0.3, 0.5],
      cloud: [0.1, 0.4],
      sea: [0.7, 1.1],
      ice: [0.6, 1.0],
      snow: [0.0, 0.15],
      warmth: 0.8,
    },
  ],
};

export const SEASON_KEYS = ['summer', 'autumn', 'winter', 'spring'];

/** A season for a visitor who named none: summer most often, the others now and then. */
export function seasonFromSeed(seed) {
  const random = mulberry32(seed * 7 + 13);
  const draw = random();
  if (draw < 0.46) return 'summer';
  if (draw < 0.68) return 'spring';
  if (draw < 0.86) return 'autumn';
  return 'winter';
}

const WARM_SUN = new THREE.Color(1.0, 0.72, 0.46);
const WHITE_SUN = new THREE.Color(1.0, 0.97, 0.92);
const MOON = new THREE.Color(0.62, 0.72, 0.95);

function mixColor(a, b, t) {
  return new THREE.Color().copy(a).lerp(b, Math.min(1, Math.max(0, t)));
}

/**
 * Turn a seed and a season into everything the renderer needs.
 */
export function composeScene(seed, season = 'summer') {
  const looks = LOOKS[season] || LOOKS.summer;
  const random = mulberry32(seed * 31 + SEASON_KEYS.indexOf(season) * 977 + 5);
  const look = pick(random, looks);

  const sunElevation = range(random, look.sunElevation[0], look.sunElevation[1]);
  // The sun stands somewhere ahead of the camera, to one side, so the glitter path crosses the frame.
  const sunAzimuth = range(random, -70, 70) + (random() < 0.5 ? 0 : 180) * (random() < 0.25 ? 1 : 0);
  const haze = range(random, look.haze[0], look.haze[1]);
  const cloud = range(random, look.cloud[0], look.cloud[1]);
  const seaState = range(random, look.sea[0], look.sea[1]);
  const iceCover = range(random, look.ice[0], look.ice[1]);
  const snow = range(random, look.snow[0], look.snow[1]);
  const swellBearing = range(random, 0, 360);

  const night = sunElevation < -8;
  const twilight = sunElevation < 0 && !night;
  const elevationRad = THREE.MathUtils.degToRad(sunElevation);
  const azimuthRad = THREE.MathUtils.degToRad(sunAzimuth);

  // Where the light comes from. At night it is the moon, placed higher so the sea has a glitter path.
  const lightElevation = night ? THREE.MathUtils.degToRad(range(random, 14, 26)) : Math.max(elevationRad, THREE.MathUtils.degToRad(2.5));
  const lightDirection = new THREE.Vector3(
    Math.sin(azimuthRad) * Math.cos(lightElevation),
    Math.sin(lightElevation),
    -Math.cos(azimuthRad) * Math.cos(lightElevation),
  ).normalize();
  const sunDirection = new THREE.Vector3(
    Math.sin(azimuthRad) * Math.cos(elevationRad),
    Math.sin(elevationRad),
    -Math.cos(azimuthRad) * Math.cos(elevationRad),
  ).normalize();

  // Colour of the direct light: warm when the sun is low and the air clear, white higher up, blue from the moon.
  const lowSun = 1 - THREE.MathUtils.smoothstep(sunElevation, 4, 24);
  const warm = Math.min(1, lowSun * (0.55 + 0.45 * look.warmth) + look.warmth * 0.25);
  let lightColor = mixColor(WHITE_SUN, WARM_SUN, warm);
  let lightIntensity = (1 - cloud * 0.72) * (0.9 + 1.5 * THREE.MathUtils.smoothstep(sunElevation, 2, 22));
  if (twilight) {
    lightColor = new THREE.Color(1.0, 0.62, 0.42);
    lightIntensity = 0.22 * (1 - cloud * 0.6);
  }
  if (night) {
    lightColor = MOON.clone();
    lightIntensity = 0.3 * (1 - cloud * 0.6);
  }

  // Sky: a cold blue overhead, the horizon lighter; grey takes over as cloud and haze grow.
  const clearZenith = new THREE.Color(0.11, 0.27, 0.52);
  const clearHorizon = new THREE.Color(0.62, 0.76, 0.88);
  const greyZenith = new THREE.Color(0.36, 0.4, 0.45);
  const greyHorizon = new THREE.Color(0.6, 0.63, 0.66);
  const overcast = Math.min(1, cloud * 0.9 + haze * 0.25);
  let zenith = mixColor(clearZenith, greyZenith, overcast);
  let horizon = mixColor(clearHorizon, greyHorizon, overcast);
  const horizonGlow = mixColor(new THREE.Color(0, 0, 0), new THREE.Color(1.0, 0.6, 0.3), warm * (1 - cloud * 0.8));
  let skyBrightness = 0.55 + 0.6 * THREE.MathUtils.smoothstep(sunElevation, 0, 20);
  skyBrightness *= 1 - cloud * 0.28;

  if (twilight) {
    zenith = new THREE.Color(0.05, 0.09, 0.22);
    horizon = new THREE.Color(0.42, 0.33, 0.42);
    skyBrightness = 0.75;
  }
  if (night) {
    zenith = new THREE.Color(0.006, 0.012, 0.035);
    horizon = new THREE.Color(0.03, 0.055, 0.1);
    skyBrightness = 1.0;
  }

  // The fog is the colour of the air at the horizon, so the sea melts into the sky instead of ending.
  const fogColor = horizon.clone().multiplyScalar(skyBrightness * (night ? 1.0 : 0.96));
  // One unit is 128 mm. In clear air the far water only softens at the horizon; in a blizzard the
  // world ends some fifteen metres from the lens.
  const fogDensity = 0.00045 + haze * haze * 0.0062 + snow * 0.0055;

  // Water: near black-blue in the troughs, a grey-green scatter where light gets through the crests.
  const deep = mixColor(new THREE.Color(0.004, 0.02, 0.042), new THREE.Color(0.016, 0.028, 0.038), overcast);
  const scatter = mixColor(new THREE.Color(0.012, 0.105, 0.15), new THREE.Color(0.05, 0.1, 0.115), overcast);
  if (night) {
    deep.multiplyScalar(0.25);
    scatter.multiplyScalar(0.18);
  }
  if (twilight) {
    deep.multiplyScalar(0.55);
    scatter.multiplyScalar(0.45);
  }

  return {
    seed,
    season,
    lookId: look.id,
    title: look.title,
    night,
    twilight,
    sunElevationDeg: sunElevation,
    sunAzimuthDeg: sunAzimuth,
    sunDirection,
    lightDirection,
    lightColor,
    lightIntensity,
    sky: {
      zenith,
      horizon,
      horizonGlow,
      brightness: skyBrightness,
      haze,
      cloud,
      stars: night ? 1 : twilight ? 0.25 : 0,
      aurora: night ? range(random, 0.55, 1.0) : 0,
      sunDisc: night || cloud > 0.8 ? 0 : 1,
    },
    fog: { color: fogColor, density: fogDensity },
    sea: {
      state: seaState,
      swellBearingDeg: swellBearing,
      deep,
      scatter,
      foam: THREE.MathUtils.clamp((seaState - 0.75) * 1.1 + snow * 0.2, 0.05, 1.0),
    },
    // Seen from below the surface: the colour the water fades to and how fast it does.
    water: {
      color: deep.clone().multiplyScalar(1.7).add(scatter.clone().multiplyScalar(0.5)),
      density: 0.0062,
    },
    ice: { cover: iceCover },
    snow: { rate: snow },
    exposure: night ? 1.25 : twilight ? 1.1 : 0.82 + cloud * 0.12,
  };
}

/** One line for the screen, so a visitor knows what was drawn. */
export function describeScene(scene) {
  const height = scene.sea.state < 0.8 ? 'slight sea' : scene.sea.state < 1.2 ? 'moderate sea' : 'heavy sea';
  const ice = scene.ice.cover < 0.4 ? 'open pack' : scene.ice.cover < 0.75 ? 'close pack' : 'very close pack';
  return `${scene.title} · ${height} · ${ice}`;
}
