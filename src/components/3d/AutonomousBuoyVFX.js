import * as THREE from 'three';
import { buildDhruvaHull, level } from './DhruvaHullVFX';
import { buildCarrierBlade } from './CarrierBoardVFX';

/**
 * The buoy: hull DHRUVA-H2.3 with winch W1, afloat.
 *
 * The parts are built in DhruvaHullVFX.js (hull, winch, keel) and CarrierBoardVFX.js (the blade with
 * the carrier board). This file hangs them on the groups that move together, moves the hull on the
 * water, and opens it up:
 *
 *   lid                              lifts off
 *   hood of the winch                lifts off the winch
 *   deck plate, winch and blade      lift out of the hull together: the blade hangs from the deck
 *   keel can, cone and belt, tube,
 *   the two batteries, ring keel     stay where they are
 *
 * The buoy drifts: nothing holds it to the sea floor, and no mooring is part of the design. Its
 * place in the scene is the place of the lens, and the ice moves past it.
 *
 * The origin of the buoy is on its axis at the waterline.
 */
const MM_LIFT_LID = 400;
const MM_LIFT_HOOD = 265;
const MM_LIFT_DECK = 165;

export function createAutonomousBuoy() {
  const buoyRoot = new THREE.Group();
  buoyRoot.name = 'autonomousBuoyRoot';

  const hull = buildDhruvaHull();
  const blade = buildCarrierBlade();

  // What lifts out with the deck plate.
  const deckAssembly = new THREE.Group();
  deckAssembly.name = 'deck_assembly';
  deckAssembly.add(hull.deckGroup, hull.winchGroup, blade);

  buoyRoot.add(hull.shell, hull.keelGroup, hull.lidGroup, hull.hoodGroup, deckAssembly);

  // On the bench the buoy stands on its ring keel.
  const bench = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.7, 0.16, 64),
    new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.85, metalness: 0.0 }),
  );
  bench.name = 'bench';
  bench.position.y = level(-400 - 6.5) - 0.08;
  bench.visible = false;
  buoyRoot.add(bench);

  // Everything that is shut inside the closed hull. It is not drawn until the hull is opened, or a
  // part is picked and the rest turns to glass.
  const inside = [hull.railA, hull.railB, hull.antennas, hull.hoodGroup, deckAssembly];
  const setInsideVisible = (visible) => {
    inside.forEach((group) => {
      group.visible = visible;
    });
  };
  setInsideVisible(false);

  // The group a part rides on when the hull is opened up; everything else rides on the hull itself.
  const carriedBy = {
    lid: hull.lidGroup,
    antenna: hull.lidGroup,
    deck: deckAssembly,
    winch_drum: deckAssembly,
    carrier: deckAssembly,
    esp32_s3: deckAssembly,
    supervisor: deckAssembly,
    lora: deckAssembly,
    gnss: deckAssembly,
    imu: deckAssembly,
  };

  // ── How the hull answers the sea ──
  // Heave: 12.3 kg on a waterplane of 0.073 m² gives a stiffness of 0.73 N/mm and, with the water
  // that moves with the hull, a period near one second. Roll: a metacentric height of 105 mm and the
  // ring keel far below give a period near two seconds. Both are lightly damped, as a small hull is.
  const HEAVE_RATE = (2 * Math.PI) / 0.95;
  const HEAVE_STIFFNESS = HEAVE_RATE * HEAVE_RATE;
  const HEAVE_DAMPING = 2 * 0.38 * HEAVE_RATE;
  const ROLL_RATE = (2 * Math.PI) / 1.8;
  const ROLL_STIFFNESS = ROLL_RATE * ROLL_RATE;
  const ROLL_DAMPING = 2 * 0.3 * ROLL_RATE;
  const FIXED_STEP = 1.0 / 60.0;
  const MAX_SUBSTEPS = 3;

  let heavePos = 0.0;
  let heaveVel = 0.0;
  let pitchAngle = 0.0;
  let pitchVel = 0.0;
  let rollAngle = 0.0;
  let rollVel = 0.0;
  let rideWaves = 1.0;
  let accumulator = 0.0;

  return {
    buoyRoot,
    hull,
    blade,
    bench,
    setInsideVisible,
    frameOf: (partId) => carriedBy[partId] || buoyRoot,
    // The matrix of the hull is brought up to date once a frame, in `update`; these only read it.
    getWinchExitWorldPosition: (target = new THREE.Vector3()) => target.copy(hull.winchExit).applyMatrix4(deckAssembly.matrixWorld),
    getDockedWorldPosition: (target = new THREE.Vector3()) => target.copy(hull.podStowed).applyMatrix4(buoyRoot.matrixWorld),
    getTubeMouthWorldPosition: (target = new THREE.Vector3()) => target.copy(hull.tubeMouth).applyMatrix4(buoyRoot.matrixWorld),

    /**
     * One frame of the buoy.
     *   waveElevation, surgeX, surgeZ   the water under the hull: its height and how far it carries the hull
     *   pitch, roll                     the slope of that water, as the lean the hull is drawn toward
     *   exploded                        0 closed, 1 opened up
     *   onBench                         true in the electronics view: no sea, the hull held still
     *   lineOut                         metres of line off the drum
     */
    update: ({ time = 0, delta = 0.016, waveElevation = 0, surgeX = 0, surgeZ = 0, pitch = 0, roll = 0, exploded = 0, onBench = false, lineOut = 0 }) => {
      accumulator += Math.min(Math.max(delta, 0.001), 0.05);
      let steps = 0;
      while (accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
        const dt = FIXED_STEP;

        // Up and down: buoyancy pulls the hull to the surface that passes under it.
        heaveVel += ((waveElevation - heavePos) * HEAVE_STIFFNESS - heaveVel * HEAVE_DAMPING) * dt;
        heavePos += heaveVel * dt;

        // Leaning: the hull follows the slope of the water.
        pitchVel += ((pitch - pitchAngle) * ROLL_STIFFNESS - pitchVel * ROLL_DAMPING) * dt;
        pitchAngle += pitchVel * dt;
        rollVel += ((roll - rollAngle) * ROLL_STIFFNESS - rollVel * ROLL_DAMPING) * dt;
        rollAngle += rollVel * dt;

        if (onBench) {
          pitchVel *= 0.05;
          rollVel *= 0.05;
          heaveVel *= 0.05;
          pitchAngle *= 0.4;
          rollAngle *= 0.4;
          heavePos *= 0.7;
        }
        rideWaves += ((onBench ? 0.0 : 1.0) - rideWaves) * Math.min(1.0, dt * 4.0);

        accumulator -= FIXED_STEP;
        steps += 1;
      }
      if (steps >= MAX_SUBSTEPS) accumulator = 0;

      // The water that carries the hull also moves it to and fro with every wave. A round hull has
      // no heading of its own: it turns slowly, a little this way and a little that.
      buoyRoot.position.set(surgeX * rideWaves, heavePos, surgeZ * rideWaves);
      buoyRoot.rotation.x = pitchAngle;
      buoyRoot.rotation.z = rollAngle;
      buoyRoot.rotation.y = (0.3 * Math.sin(time * 0.061) + 0.12 * Math.sin(time * 0.023 + 1.3)) * rideWaves;

      // Opened up.
      hull.lidGroup.position.y = exploded * MM_LIFT_LID * (1 / 128);
      hull.hoodGroup.position.y = exploded * MM_LIFT_HOOD * (1 / 128);
      deckAssembly.position.y = exploded * MM_LIFT_DECK * (1 / 128);
      bench.visible = onBench;

      hull.setLineOut(lineOut);

      // Where the hull is now, for everything that hangs from it (line and pod).
      buoyRoot.updateMatrixWorld(true);
    },
  };
}
