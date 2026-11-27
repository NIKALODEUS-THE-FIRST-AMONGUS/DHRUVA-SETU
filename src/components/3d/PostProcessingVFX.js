import * as THREE from 'three';

/**
 * The finish of the picture.
 *
 * The scene is drawn once, straight to the screen. Tone mapping is done by the renderer; the vignette
 * and the film grain are two layers of CSS above the canvas, which cost the graphics chip nothing.
 * There is no bloom pass and no second full-screen pass: on integrated graphics those took more time
 * than the scene itself.
 *
 * The object keeps the names the rest of the application calls (`composer.render`, `setQualityTier`,
 * `setBloomEnabled` and so on), so the settings panel works as before.
 */

// Most pixels a quality tier may draw per CSS pixel. Higher than this the eye gains nothing here.
const PIXEL_RATIO_LIMIT = { low: 1.0, medium: 1.25, high: 1.5 };

function buildGrainImage(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    // A speck is either lighter or darker than the picture, and mostly faint: on average the
    // picture keeps its brightness.
    const draw = Math.random();
    const value = draw > 0.5 ? 255 : 0;
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = Math.floor(Math.abs(draw - 0.5) * 2 * 9);
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

export function setupPostProcessing(renderer, scene, camera) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // The two layers of the lens. They never take a click and never change size with the scene.
  const host = renderer.domElement.parentElement;
  const vignette = document.createElement('div');
  vignette.className = 'lens-vignette';
  const grain = document.createElement('div');
  grain.className = 'lens-grain';
  grain.style.backgroundImage = `url(${buildGrainImage()})`;
  if (host) {
    host.appendChild(vignette);
    host.appendChild(grain);
  }

  let tier = 'high';
  let sceneExposure = 0.9;
  let toneMappingGain = 1.0;
  let underwater = 0;

  // Share of the tier's pixels that is drawn. It goes down when the machine has been slow for a
  // second and a half, and is tried one step up again after a calm spell; an attempt that fails
  // doubles the wait before the next one, so the picture does not pump between two sizes.
  const LEAST_SHARE = 0.7;
  let drawShare = 1.0;
  let slowFrames = 0;
  let calmFrames = 0;
  let framesSinceRaise = 100000;
  let calmNeeded = 300;
  let frameAverage = 16.7;
  // After a step down: what the frame time was before it, and when to judge whether it helped.
  let averageBeforeStep = 0;
  let judgeIn = 0;
  let holdFrames = 0;

  function applyPixelRatio() {
    const limit = PIXEL_RATIO_LIMIT[tier] || PIXEL_RATIO_LIMIT.high;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, limit) * drawShare);
  }
  applyPixelRatio();

  function resizeToCanvas() {
    const size = renderer.getSize(new THREE.Vector2());
    renderer.setSize(size.x, size.y);
  }

  function applyExposure() {
    renderer.toneMappingExposure = sceneExposure * toneMappingGain;
  }

  return {
    composer: {
      render: () => renderer.render(scene, camera),
    },

    update: (time, cameraY = 1.0) => {
      // Under the surface the corners close in a little, as they do behind a dive mask.
      const target = cameraY < -0.1 ? 1 : 0;
      underwater += (target - underwater) * 0.1;
      vignette.style.opacity = String(0.85 + 0.15 * underwater);
    },

    setSize: () => {
      applyPixelRatio();
    },

    /** Exposure asked for by the scene of the day (scenePresets.js). */
    setExposure: (value) => {
      sceneExposure = value;
      applyExposure();
    },

    setBloomEnabled: () => {},
    setBloomStrength: () => {},

    setVignetteGrainEnabled: (enabled) => {
      vignette.style.display = enabled ? '' : 'none';
      grain.style.display = enabled ? '' : 'none';
    },

    setToneMapping: (type = 'aces') => {
      if (type === 'agx' && THREE.AgXToneMapping !== undefined) {
        renderer.toneMapping = THREE.AgXToneMapping;
        // AgX keeps more of the highlights, so it needs a little more light to sit at the same level.
        toneMappingGain = 1.22;
      } else {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        toneMappingGain = 1.0;
      }
      applyExposure();
    },

    setQualityTier: (nextTier) => {
      tier = PIXEL_RATIO_LIMIT[nextTier] ? nextTier : 'high';
      drawShare = 1.0;
      slowFrames = 0;
      calmFrames = 0;
      calmNeeded = 300;
      applyPixelRatio();
      resizeToCanvas();
    },

    /** Called every frame with the time the last frame took, in milliseconds. */
    adapt: (frameMs) => {
      frameAverage += (Math.min(frameMs, 100) - frameAverage) * 0.05;
      framesSinceRaise++;
      if (frameAverage > 21) {
        slowFrames++;
        calmFrames = 0;
      } else {
        slowFrames = Math.max(0, slowFrames - 2);
        calmFrames = frameAverage < 17.6 ? calmFrames + 1 : 0;
      }

      if (holdFrames > 0) holdFrames--;
      if (judgeIn > 0) {
        judgeIn--;
        if (judgeIn === 0 && frameAverage > averageBeforeStep - 1.5) {
          // Fewer pixels did not make it faster: the pixels were not what was slow (a busy
          // machine, another program on the graphics chip). Give them back and leave it be.
          drawShare = Math.min(1, drawShare + 0.1);
          holdFrames = 1800;
          slowFrames = 0;
          applyPixelRatio();
          resizeToCanvas();
          return;
        }
      }

      if (slowFrames > 90 && drawShare > LEAST_SHARE + 0.01 && holdFrames === 0 && judgeIn === 0) {
        // Slow right after a step up: that step was too much, wait longer before trying it again.
        if (framesSinceRaise < 300) calmNeeded = Math.min(calmNeeded * 2, 7200);
        averageBeforeStep = frameAverage;
        judgeIn = 150;
        drawShare = Math.max(LEAST_SHARE, drawShare - 0.1);
        slowFrames = 0;
        calmFrames = 0;
        applyPixelRatio();
        resizeToCanvas();
      } else if (calmFrames > calmNeeded && drawShare < 0.999) {
        drawShare = Math.min(1, drawShare + 0.1);
        calmFrames = 0;
        slowFrames = 0;
        framesSinceRaise = 0;
        applyPixelRatio();
        resizeToCanvas();
      }
    },

    getDrawShare: () => drawShare,
    getFrameAverage: () => frameAverage,

    getQualityTier: () => tier,

    dispose: () => {
      vignette.remove();
      grain.remove();
    },
  };
}
