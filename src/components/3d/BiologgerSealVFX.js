import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { generateWeddellSealPelt } from './ProceduralTextures';
import { UNITS_PER_METRE } from './sceneScale';

/**
 * Weddell seals carrying the tag of the second layer.
 *
 * A seal is drawn at its true size beside the buoy: an adult is 2.8 m long, nine times the width of
 * the hull. Each body is one skin stretched over a spine of 30 rings. The spine bends every frame:
 * the hind body sweeps from side to side, which is how a seal swims, and the head lifts when the
 * animal comes up to breathe. There are no joints to show, so there are no seams.
 *
 * The tag sits on the neck, where it clears the water first; its whip aerial can only reach the
 * buoy while the seal is at the surface.
 */

const ADULT_LENGTH = 2.8 * UNITS_PER_METRE;
const RINGS = 30;
const SIDES = 16;
// Where along the body its origin lies (0 nose, 1 root of the hind flippers): at the widest point.
const ORIGIN_AT = 0.44;

// Radius of the body as a share of its length, nose to tail. A Weddell seal has a small head on a
// very thick body: about two metres round at the chest.
const GIRTH = [
  [0.0, 0.012], [0.025, 0.031], [0.06, 0.046], [0.11, 0.056], [0.16, 0.056], [0.22, 0.066],
  [0.32, 0.098], [0.44, 0.117], [0.56, 0.114], [0.68, 0.096], [0.8, 0.067], [0.9, 0.04],
  [0.97, 0.025], [1.0, 0.018],
];

function girthAt(share) {
  for (let i = 1; i < GIRTH.length; i++) {
    if (share <= GIRTH[i][0]) {
      const [s0, r0] = GIRTH[i - 1];
      const [s1, r1] = GIRTH[i];
      const t = (share - s0) / (s1 - s0);
      const eased = t * t * (3 - 2 * t);
      return r0 + (r1 - r0) * eased;
    }
  }
  return GIRTH[GIRTH.length - 1][1];
}

const smooth = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** A flipper: a flat paddle, rounded at the tip, with its root at the origin and its length along +x. */
function buildFlipper(length, width, thickness) {
  const geometry = new THREE.SphereGeometry(1, 14, 8);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const along = (x + 1) / 2;
    // Narrow at the root, widest two thirds out.
    const chord = 0.35 + 0.65 * Math.sin(Math.min(1, along * 1.25) * Math.PI * 0.62);
    position.setXYZ(i, along * length, position.getY(i) * thickness, position.getZ(i) * width * chord);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Four animals of one haul-out, each with its own round and its own way of diving.
// Rounds are in scene units; depths are in metres.
const POD_MEMBERS = [
  { id: 'WED-PRYDZ-42', size: 1.0, radius: 96, wander: 22, turn: 0.085, start: 0.0, depthMin: -14, depthMax: 0.5, dive: 0.42, tagColor: 0xd9822b },
  { id: 'WED-PRYDZ-19', size: 0.9, radius: 150, wander: 30, turn: 0.07, start: 1.9, depthMin: -32, depthMax: -6, dive: 0.35, tagColor: 0xd9822b },
  { id: 'WED-PRYDZ-07', size: 0.72, radius: 72, wander: 16, turn: 0.11, start: 3.8, depthMin: -8, depthMax: 0.5, dive: 0.58, tagColor: 0xd9822b },
  { id: 'WED-PRYDZ-88', size: 1.08, radius: 190, wander: 34, turn: 0.055, start: 5.1, depthMin: -48, depthMax: -16, dive: 0.24, tagColor: 0xd9822b },
];

export function createBiologgerSeal(splashSystem, ocean = null) {
  const podGroup = new THREE.Group();
  podGroup.name = 'wildSealPodRoot';

  const pelt = generateWeddellSealPelt();
  pelt.wrapS = THREE.MirroredRepeatWrapping;
  pelt.wrapT = THREE.MirroredRepeatWrapping;

  const peltMaterial = new THREE.MeshStandardMaterial({
    map: pelt,
    color: 0x7a7f84,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.0,
    envMapIntensity: 1.1,
  });
  // Drawn on both faces: the flippers of the left side are those of the right side, mirrored.
  const flipperMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.4, metalness: 0.0, side: THREE.DoubleSide });
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6 });

  // Triangles and texture coordinates are the same for every seal; only the positions differ.
  const indices = [];
  for (let ring = 0; ring < RINGS - 1; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * (SIDES + 1) + side;
      const b = a + 1;
      const c = a + SIDES + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const uvs = new Float32Array(RINGS * (SIDES + 1) * 2);
  const colors = new Float32Array(RINGS * (SIDES + 1) * 3);
  for (let ring = 0; ring < RINGS; ring++) {
    for (let side = 0; side <= SIDES; side++) {
      const index = ring * (SIDES + 1) + side;
      uvs[index * 2] = (side / SIDES) * 2;
      uvs[index * 2 + 1] = (ring / (RINGS - 1)) * 3;
      // Dark along the back, pale underneath, as the animal is.
      const height = Math.sin((side / SIDES) * Math.PI * 2);
      const shade = 0.86 - 0.22 * height;
      colors[index * 3] = shade;
      colors[index * 3 + 1] = shade;
      colors[index * 3 + 2] = shade * 1.02;
    }
  }

  function createSealMember(cfg) {
    const length = ADULT_LENGTH * cfg.size;
    const sealRoot = new THREE.Group();
    sealRoot.name = `seal_${cfg.id}`;
    sealRoot.rotation.order = 'YXZ';

    const positions = new Float32Array(RINGS * (SIDES + 1) * 3);
    const normals = new Float32Array(RINGS * (SIDES + 1) * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const body = new THREE.Mesh(geometry, peltMaterial);
    body.name = 'seal_body';
    body.frustumCulled = false;
    body.castShadow = false;
    sealRoot.add(body);
    // A click anywhere on a seal opens the card of the tag it carries, and the seal stays solid
    // while that card is open.
    sealRoot.userData.partId = 'seal_tag';

    // Eyes: large and dark, set wide on the small head.
    const eyeGeometry = mergeGeometries(
      [-1, 1].map((side) => new THREE.SphereGeometry(length * 0.0085, 12, 10).translate(side * 0.036 * length, 0.022 * length, 0)),
      false,
    );
    const eyes = new THREE.Mesh(eyeGeometry, eyeMaterial);
    sealRoot.add(eyes);

    // Fore flippers low on the chest, hind flippers held together behind the body.
    const foreGeometry = buildFlipper(length * 0.15, length * 0.036, length * 0.007);
    const hindGeometry = buildFlipper(length * 0.11, length * 0.03, length * 0.006);
    const mirrored = (geometry, side) => {
      const holder = new THREE.Group();
      holder.scale.x = side;
      const flipper = new THREE.Mesh(geometry, flipperMaterial);
      holder.add(flipper);
      sealRoot.add(holder);
      return { holder, mesh: flipper, side };
    };
    const foreFlippers = [-1, 1].map((side) => mirrored(foreGeometry, side));
    const hindFlippers = [-1, 1].map((side) => mirrored(hindGeometry, side));

    // The tag, glued to the fur of the neck: a housing the size of a hand and a short whip aerial.
    const tagGroup = new THREE.Group();
    const tagMaterial = new THREE.MeshStandardMaterial({ color: cfg.tagColor, roughness: 0.4, metalness: 0.05 });
    const tagMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 10), tagMaterial);
    tagMesh.rotation.x = Math.PI / 2;
    tagMesh.scale.set(1.25, 1, 0.7);
    tagMesh.name = 'seal_tag_housing';
    tagMesh.userData.partId = 'seal_tag';
    tagGroup.add(tagMesh);
    const aerialMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.5, metalness: 0.4 });
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 1.05, 6), aerialMaterial);
    aerial.position.set(0, 0.6, -0.22);
    aerial.rotation.x = -0.35;
    aerial.name = 'seal_tag_aerial';
    aerial.userData.partId = 'seal_tag';
    tagGroup.add(aerial);
    const tagLedMat = new THREE.MeshBasicMaterial({ color: 0x064e3b });
    const tagLed = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), tagLedMat);
    tagLed.position.set(0, 0.15, 0.3);
    tagLed.name = 'seal_tag_led';
    tagLed.userData.partId = 'seal_tag';
    tagGroup.add(tagLed);
    sealRoot.add(tagGroup);

    podGroup.add(sealRoot);

    return {
      cfg,
      length,
      sealRoot,
      positions,
      normals,
      geometry,
      eyes,
      foreFlippers,
      hindFlippers,
      tagGroup,
      tagMesh,
      tagLedMat,
      wasBreaching: false,
    };
  }

  const seals = POD_MEMBERS.map(createSealMember);

  const centre = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const sideways = new THREE.Vector3();
  const upward = new THREE.Vector3();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);

  /** Middle of the body at a share of its length, in the seal's own frame, for this stroke. */
  function spinePoint(seal, share, stroke, lift, out) {
    const length = seal.length;
    const sweep = smooth(0.3, 1.0, share);
    const lateral = sweep * sweep * 0.075 * length * Math.sin(stroke - share * 3.4)
      - (1 - smooth(0.0, 0.32, share)) * 0.008 * length * Math.sin(stroke);
    const raised = (1 - smooth(0.02, 0.36, share)) * lift * 0.075 * length;
    out.set(lateral, raised, (ORIGIN_AT - share) * length);
    return out;
  }

  function shapeBody(seal, stroke, lift) {
    const { positions, normals, length } = seal;
    for (let ring = 0; ring < RINGS; ring++) {
      const share = ring / (RINGS - 1);
      spinePoint(seal, share, stroke, lift, centre);
      spinePoint(seal, Math.min(1, share + 0.02), stroke, lift, ahead);
      tangent.copy(centre).sub(ahead);
      if (share + 0.02 > 1) {
        spinePoint(seal, share - 0.02, stroke, lift, ahead);
        tangent.copy(ahead).sub(centre);
      }
      tangent.normalize();
      sideways.crossVectors(WORLD_UP, tangent).normalize();
      upward.crossVectors(tangent, sideways);
      const radius = girthAt(share) * length;
      for (let side = 0; side <= SIDES; side++) {
        const angle = (side / SIDES) * Math.PI * 2;
        const across = Math.cos(angle);
        // Flatter underneath than on the back.
        const high = Math.sin(angle) * (Math.sin(angle) < 0 ? 0.86 : 1.0);
        const index = (ring * (SIDES + 1) + side) * 3;
        const nx = sideways.x * across + upward.x * high;
        const ny = sideways.y * across + upward.y * high;
        const nz = sideways.z * across + upward.z * high;
        positions[index] = centre.x + nx * radius;
        positions[index + 1] = centre.y + ny * radius;
        positions[index + 2] = centre.z + nz * radius;
        normals[index] = nx;
        normals[index + 1] = ny;
        normals[index + 2] = nz;
      }
    }
    seal.geometry.attributes.position.needsUpdate = true;
    seal.geometry.attributes.normal.needsUpdate = true;

    // Eyes, flippers and tag ride on the spine.
    spinePoint(seal, 0.075, stroke, lift, centre);
    seal.eyes.position.copy(centre);
    // Each flipper is set as for the right side; its holder mirrors it for the left.
    seal.foreFlippers.forEach(({ holder, mesh, side }) => {
      spinePoint(seal, 0.33, stroke, lift, centre);
      holder.position.set(centre.x, centre.y, centre.z);
      mesh.position.set(0.085 * length, -0.055 * length, 0);
      mesh.rotation.set(0, 0.95, -0.45 + 0.12 * Math.sin(stroke * 0.6 + side));
    });
    seal.hindFlippers.forEach(({ holder, mesh, side }) => {
      spinePoint(seal, 1.0, stroke, lift, centre);
      spinePoint(seal, 0.96, stroke, lift, ahead);
      // Blades upright, trailing behind the body, opening on the side the stroke pushes against.
      const trailing = Math.atan2(centre.x - ahead.x, ahead.z - centre.z);
      const fan = 0.16 + 0.22 * Math.max(0, Math.sin(stroke - 3.4) * side);
      holder.position.set(centre.x, centre.y, centre.z);
      mesh.rotation.set(Math.PI / 2, Math.PI / 2 - fan - trailing * side, 0);
    });
    spinePoint(seal, 0.2, stroke, lift, centre);
    seal.tagGroup.position.set(centre.x, centre.y + girthAt(0.2) * length * 0.98, centre.z);
  }

  const primarySeal = seals[0];
  const hidden = new THREE.Group();

  return {
    sealRoot: primarySeal.sealRoot,
    podGroup,
    seals,
    bubbleGroup: hidden,
    tagMesh: primarySeal.tagMesh,
    signalBeam: hidden,
    update: (time, buoyWorldPos) => {
      let closestDist = Infinity;
      let nearestSeal = null;
      let anyAtSurfaceInRange = false;

      seals.forEach((seal) => {
        const { cfg, sealRoot, tagLedMat, length } = seal;

        // The round the animal swims, and its dive.
        const pathAngle = time * cfg.turn + cfg.start;
        const pathRadius = cfg.radius + Math.sin(time * 0.11 + cfg.start) * cfg.wander;
        const sx = Math.cos(pathAngle) * pathRadius;
        const sz = Math.sin(pathAngle) * pathRadius;
        const divePhase = Math.sin(time * cfg.dive * 0.5 + cfg.start);
        let sy = (cfg.depthMin + (divePhase + 1.0) * 0.5 * (cfg.depthMax - cfg.depthMin)) * UNITS_PER_METRE;

        // At the top of a dive it lies at the surface and breathes: back awash, head up.
        const girth = girthAt(ORIGIN_AT) * length;
        const isBreaching = cfg.depthMax >= 0 && sy > -girth * 0.9;
        let lift = 0;
        if (isBreaching) {
          const surface = ocean ? ocean.getWaveHeight(sx, sz) : 0;
          sy = surface - girth * 0.42 + Math.sin(time * 1.3 + cfg.start) * 0.12;
          lift = 0.75 + 0.25 * Math.sin(time * 0.9 + cfg.start);
        }

        sealRoot.position.set(sx, sy, sz);
        // Nose along the round it swims, and down when it dives.
        sealRoot.rotation.y = -pathAngle;
        sealRoot.rotation.x = isBreaching ? 0 : -Math.cos(time * cfg.dive * 0.5 + cfg.start) * 0.2;
        sealRoot.rotation.z = isBreaching ? 0 : Math.sin(time * 1.1 + cfg.start) * 0.07;

        // One sweep of the hind body takes about a second and a half; slower while it rests.
        const stroke = time * (isBreaching ? 1.6 : 4.0) + cfg.start;
        shapeBody(seal, stroke, lift);

        if (splashSystem) {
          if (isBreaching && !seal.wasBreaching) {
            splashSystem.triggerSplash(sx, sz);
          }
          if (!isBreaching && Math.random() < 0.06) {
            splashSystem.emitBubble(sx, sy + girth, sz);
          }
        }
        seal.wasBreaching = isBreaching;

        const distToBuoy = Math.hypot(sx - buoyWorldPos.x, sz - buoyWorldPos.z);
        const inRange = distToBuoy < 260;
        if (distToBuoy < closestDist) {
          closestDist = distToBuoy;
          nearestSeal = seal;
        }
        if (inRange && isBreaching) {
          anyAtSurfaceInRange = true;
        }

        // The light on the tag: bright while it can talk to the buoy, dim under water.
        tagLedMat.color.setHex(isBreaching && inRange ? 0x34d399 : 0x064e3b);
      });

      return {
        closestDistance: closestDist,
        activeSealId: nearestSeal ? nearestSeal.cfg.id : null,
        isBreaching: anyAtSurfaceInRange,
        // in metres
        sealDepth: primarySeal ? Math.abs(Math.min(0, primarySeal.sealRoot.position.y)) / UNITS_PER_METRE : 0,
      };
    },
  };
}
