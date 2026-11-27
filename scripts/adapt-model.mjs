// Runs the rule that decides how many pixels are drawn (PostProcessingVFX.js, `adapt`) against
// models of machines, frame by frame, and prints every change of the share. No browser is needed.
//
//   node scripts/adapt-model.mjs
//
// A machine is the time a frame takes on the processor, on the graphics chip for work that does
// not depend on the size of the picture, and on the graphics chip for the pixels at full share.
// A frame is shown on the beat of a 60 Hz screen, as a browser shows it. The run fails if a
// machine ends at a share other than the one written beside it.
import * as THREE from 'three';

globalThis.window = { devicePixelRatio: 1.25 };
const drawingStub = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => {} };
globalThis.document = {
  createElement: () => ({ style: {}, className: '', getContext: () => drawingStub, toDataURL: () => 'data:,', remove: () => {} }),
};

const { setupPostProcessing } = await import('../src/components/3d/PostProcessingVFX.js');

function rendererStub() {
  let ratio = 1;
  const size = new THREE.Vector2(1536, 864);
  const canvas = { parentElement: null, style: {}, width: 1536, height: 864 };
  return {
    domElement: canvas,
    getPixelRatio: () => ratio,
    setPixelRatio: (value) => {
      ratio = value;
      canvas.width = Math.floor(size.x * ratio);
      canvas.height = Math.floor(size.y * ratio);
    },
    getSize: (target) => target.copy(size),
    setViewport: () => {},
    setScissor: () => {},
    setScissorTest: () => {},
    render: () => {},
  };
}

const BEAT = 1000 / 60;
let failures = 0;

function run(name, seconds, expected, machine) {
  const post = setupPostProcessing(rendererStub(), null, null);
  let clock = 0;
  let lastShare = post.getDrawShare();
  const changes = [];
  while (clock < seconds * 1000) {
    const { processor, fixed, pixels, other = 0 } = typeof machine === 'function' ? machine(clock / 1000) : machine;
    const share = post.getDrawShare();
    const work = processor + fixed + pixels * share * share + other;
    const frame = Math.max(1, Math.ceil(work / BEAT)) * BEAT;
    clock += frame;
    post.adapt(frame);
    if (post.getDrawShare() !== lastShare) {
      lastShare = post.getDrawShare();
      changes.push(`${(clock / 1000).toFixed(0)} s → ${lastShare.toFixed(1)}`);
    }
  }
  const ended = post.getDrawShare().toFixed(1);
  const ok = ended === expected.toFixed(1);
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${name.padEnd(44)} ends at ${ended} (expected ${expected.toFixed(1)}); ${changes.length} changes: ${changes.slice(0, 10).join(', ')}${changes.length > 10 ? ', …' : ''}`);
}

// Milliseconds a frame.
run('fast machine', 120, 1.0, { processor: 2.5, fixed: 3, pixels: 6 });
run('pixels cost 15 ms: two steps bring the pace back', 300, 0.8, { processor: 2.5, fixed: 3, pixels: 15 });
run('just over the beat at full share', 300, 0.9, { processor: 2.5, fixed: 3, pixels: 11.5 });
run('slow graphics chip', 300, 0.7, { processor: 3, fixed: 5, pixels: 45 });
run('busy machine, the pixels are not the cause', 900, 1.0, { processor: 2.5, fixed: 3, pixels: 6, other: 14 });
run('busy for a minute, then quiet', 600, 1.0, (t) => ({ processor: 2.5, fixed: 3, pixels: 6, other: t < 60 ? 14 : 0 }));
run('quiet, then another program takes the chip', 600, 0.8, (t) => ({ processor: 2.5, fixed: 3, pixels: t < 60 ? 9 : 15 }));

process.exit(failures ? 1 : 0);
