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

  // Share of the tier's pixels that is drawn, counted along one side. It goes down step by step
  // while the machine is slow, and is tried one step up again after a calm spell; an attempt that
  // fails doubles the wait before the next one, so the picture does not pump between two sizes.
  const LEAST_SHARE = 0.7;
  const FIRST_HOLD = 1800;
  let drawShare = 1.0;
  let slowFrames = 0;
  let calmFrames = 0;
  let framesSinceRaise = 100000;
  let calmNeeded = 300;
  let frameAverage = 16.7;
  // A descent: steps down, one a second, while the machine stays slow. What the frame time and
  // the share were before it, and when to judge whether it helped.
  let descending = false;
  let averageBeforeDescent = 0;
  let shareBeforeDescent = 1.0;
  let judgeIn = 0;
  // After a step down that did not help: how long to leave the size alone. Doubled every time.
  let holdFrames = 0;
  let holdNeeded = FIRST_HOLD;
  const pictureSize = new THREE.Vector2();

  // A smaller share is drawn into the lower left corner of the same drawing buffer, and the canvas
  // is enlarged by CSS until that corner fills the frame. The buffer itself keeps its size: giving
  // the canvas a new one makes the browser wait for the graphics chip, a pause of 0.1 to 0.2 s
  // that one can see (measured, 27 Nov 2026).
  function applyShare() {
    const ratio = renderer.getPixelRatio();
    renderer.getSize(pictureSize);
    const full = drawShare > 0.999;
    const drawnWidth = full ? pictureSize.x * ratio : Math.round(pictureSize.x * ratio * drawShare);
    const drawnHeight = full ? pictureSize.y * ratio : Math.round(pictureSize.y * ratio * drawShare);
    renderer.setViewport(0, 0, drawnWidth / ratio, drawnHeight / ratio);
    renderer.setScissor(0, 0, drawnWidth / ratio, drawnHeight / ratio);
    renderer.setScissorTest(!full);
    const canvas = renderer.domElement;
    canvas.style.transformOrigin = '0 100%';
    // One pixel more than an exact fit: the outermost row and column would otherwise be blended
    // with the undrawn buffer beside them and show as a faint dark line at the top and the right.
    canvas.style.transform = full
      ? ''
      : `scale(${canvas.width / (drawnWidth - 1)}, ${canvas.height / (drawnHeight - 1)})`;
  }

  // The pixel ratio follows the tier and the screen. It changes the drawing buffer, so it is set
  // only when it really differs.
  function applyPixelRatio() {
    const limit = PIXEL_RATIO_LIMIT[tier] || PIXEL_RATIO_LIMIT.high;
    const ratio = Math.min(window.devicePixelRatio || 1, limit);
    if (Math.abs(renderer.getPixelRatio() - ratio) > 0.001) renderer.setPixelRatio(ratio);
    applyShare();
  }
  applyPixelRatio();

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
      descending = false;
      judgeIn = 0;
      holdFrames = 0;
      holdNeeded = FIRST_HOLD;
      applyPixelRatio();
    },

    /** Called every frame with the time the last frame took, in milliseconds. */
    adapt: (frameMs) => {
      frameAverage += (Math.min(frameMs, 100) - frameAverage) * 0.05;
      framesSinceRaise++;
      const slow = frameAverage > 21;
      if (slow) {
        slowFrames = Math.min(slowFrames + 1, 120);
        calmFrames = 0;
      } else {
        slowFrames = Math.max(0, slowFrames - 2);
        calmFrames = frameAverage < 17.6 ? calmFrames + 1 : 0;
      }
      if (holdFrames > 0) holdFrames--;

      // A descent has done its work as soon as the pace is back.
      if (descending && !slow && slowFrames === 0) {
        descending = false;
        judgeIn = 0;
        holdNeeded = FIRST_HOLD;
      }

      // Otherwise it is judged as a whole at the least share. A screen shows a frame only on its
      // own beat, so one step often changes nothing one can measure while the next one doubles the
      // pace: a single step says little.
      if (judgeIn > 0) {
        judgeIn--;
        if (judgeIn === 0 && descending) {
          descending = false;
          if (frameAverage > averageBeforeDescent - 1.5) {
            // Fewer pixels did not make it faster: the pixels were not what was slow (a busy
            // machine, another program on the graphics chip). Give them back and leave it be,
            // for twice as long every time this happens.
            drawShare = shareBeforeDescent;
            holdFrames = holdNeeded;
            holdNeeded = Math.min(holdNeeded * 2, 28800);
            slowFrames = 0;
            applyShare();
            return;
          }
          holdNeeded = FIRST_HOLD;
        }
      }

      // Slow right after a step up: that step was too much. It is taken back within the second,
      // and the wait before the next try is doubled.
      const justRaised = framesSinceRaise < 300;
      if (slow && slowFrames > (justRaised ? 20 : 90) && drawShare > LEAST_SHARE + 0.01 && holdFrames === 0 && judgeIn === 0) {
        if (justRaised) {
          calmNeeded = Math.min(calmNeeded * 2, 18000);
          framesSinceRaise = 100000;
        }
        if (!descending) {
          descending = true;
          averageBeforeDescent = frameAverage;
          shareBeforeDescent = drawShare;
        }
        drawShare = Math.max(LEAST_SHARE, drawShare - 0.1);
        // The next step follows after another second of slow frames.
        slowFrames = 30;
        calmFrames = 0;
        if (drawShare <= LEAST_SHARE + 0.01) judgeIn = 150;
        applyShare();
      } else if (calmFrames > calmNeeded && drawShare < 0.999) {
        drawShare = Math.min(1, drawShare + 0.1);
        calmFrames = 0;
        slowFrames = 0;
        framesSinceRaise = 0;
        applyShare();
      }
    },

    getDrawShare: () => drawShare,
    /** For a check of the picture at a given share; the adaptation takes over again afterwards. */
    setDrawShare: (share) => {
      drawShare = THREE.MathUtils.clamp(share, LEAST_SHARE, 1);
      descending = false;
      judgeIn = 0;
      applyShare();
    },
    getFrameAverage: () => frameAverage,

    getQualityTier: () => tier,

    dispose: () => {
      vignette.remove();
      grain.remove();
    },
  };
}
