import * as THREE from 'three';
import { CONFIG } from '../../constants/config';
import { MM, revolve, consolidate } from './DhruvaHullVFX';
import { UNITS_PER_METRE } from './sceneScale';

/**
 * The profiling pod and its line.
 *
 * The pod is the Ø60 × 220 mm tube that is stowed inside the cradle tube of hull DHRUVA-H2.3 and is
 * lowered through the ring keel. It is not designed in detail yet (project file, register G8): what
 * is drawn is its size, its rounded top and the probes its plan names.
 *
 * The line is 0.8 mm braid and carries load only: no power and no data go down it. It is drawn as a
 * chain of 33 points that hangs, trails in the current and swings as a line does; the pod turns to
 * follow its last link. While any of the pod is still inside the tube, the tube holds it on the axis
 * of the hull.
 */
// The eye for the line is this far above the middle of the pod.
const EYE = 116 * MM;
// Line paid out before the top of the pod is clear of the mouth of the tube, in metres.
const IN_TUBE_M = 0.34;
export function createCTDSonde() {
  const sondeGroup = new THREE.Group();
  sondeGroup.name = "ctdSondeGroup";
  sondeGroup.position.set(0, -1.06, 0);

  // ── The profiling pod: a printed tube Ø60 × 220 mm that parks inside the cradle tube of the hull.
  // Its middle is the origin of this group; the line is made fast to a small eye on its top.
  // Sizes are in millimetres, as on the hull.
  const podPaint = new THREE.MeshStandardMaterial({ color: 0xe4e7e5, roughness: 0.45, metalness: 0.0 });
  const podBand = new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.5, metalness: 0.0 });
  const podSteel = new THREE.MeshStandardMaterial({ color: 0xb4bac0, roughness: 0.3, metalness: 0.9 });
  const podDark = new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.6, metalness: 0.1 });
  const probeSteel = podSteel.clone();

  const podPart = (mesh, partId, name) => {
    mesh.userData.partId = partId;
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    sondeGroup.add(mesh);
    return mesh;
  };

  // Body: flat sensor end below, rounded top so it finds its way back into the tube.
  podPart(
    new THREE.Mesh(
      revolve(
        [
          [[0, -110], [25, -110]],
          [[25, -110], [30, -105]],
          [[30, -105], [30, 44]],
          [[30, 62], [30, 90]],
          [[30, 90], [29, 99], [25, 105.5], [17, 109], [7, 110]],
          [[7, 110], [0, 110]],
        ],
        40,
        0,
        Math.PI * 2,
        0,
      ),
      podPaint,
    ),
    'ctd_sonde',
    'ctd_body',
  );

  // One orange band, so the pod can be seen in dark water and its turning can be read.
  podPart(new THREE.Mesh(revolve([[[30.2, 44], [30.2, 62]]], 40, 0, Math.PI * 2, 0), podBand), 'ctd_sonde', 'ctd_stripe');

  // Eye for the line: small, because the stowed pod stands 8 mm under the winch.
  const bail = podPart(new THREE.Mesh(new THREE.TorusGeometry(2.6 * MM, 0.9 * MM, 8, 16), podSteel), 'ctd_sonde', 'ctd_bail');
  bail.position.y = 112.6 * MM;

  // Sensor end: three guard posts and a ring keep the probes off the bottom and off the ice.
  const guard = new THREE.Group();
  guard.userData.partId = 'ctd_sonde';
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.5;
    const guardPost = new THREE.Mesh(new THREE.CylinderGeometry(2 * MM, 2 * MM, 26 * MM, 8), podSteel);
    guardPost.position.set(Math.cos(angle) * 24 * MM, -123 * MM, Math.sin(angle) * 24 * MM);
    guardPost.userData.partId = 'ctd_sonde';
    guard.add(guardPost);
  }
  const guardRing = new THREE.Mesh(new THREE.TorusGeometry(24 * MM, 2 * MM, 8, 28), podSteel);
  guardRing.rotation.x = Math.PI / 2;
  guardRing.position.y = -136 * MM;
  guardRing.userData.partId = 'ctd_sonde';
  guard.add(guardRing);
  guard.name = 'ctd_cage';
  sondeGroup.add(guard);

  // The probes: a temperature needle, the two electrodes of the conductivity cell, the pressure port.
  const needle = podPart(new THREE.Mesh(new THREE.CylinderGeometry(1.2 * MM, 1.2 * MM, 20 * MM, 8), probeSteel), 'ctd_sensors', 'ctd_rtd_probe');
  needle.position.set(-9 * MM, -120 * MM, 6 * MM);
  [-4, 4].forEach((offset) => {
    const electrode = podPart(new THREE.Mesh(new THREE.CylinderGeometry(2.2 * MM, 2.2 * MM, 13 * MM, 10), podDark), 'ctd_sensors', 'ctd_conductivity_cell');
    electrode.position.set(9 * MM, -116.5 * MM, offset * MM);
  });
  const pressurePort = podPart(new THREE.Mesh(new THREE.CylinderGeometry(5 * MM, 5 * MM, 3 * MM, 16), probeSteel), 'ctd_sensors', 'ctd_pressure_port');
  pressurePort.position.set(-2 * MM, -111.5 * MM, -11 * MM);

  // Status light behind the wall, near the top.
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const ledMesh = podPart(new THREE.Mesh(new THREE.SphereGeometry(2.2 * MM, 10, 8), ledMat), 'ctd_sensors', 'ctd_led_beacon');
  ledMesh.castShadow = false;
  ledMesh.position.set(0, 80 * MM, 30 * MM);

  // One mesh for each material of each part.
  consolidate(sondeGroup);

  // 2. High-Precision SCADA Micro-Callout Tag with Optical Leader Line
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 512;
  labelCanvas.height = 160;
  const labelCtx = labelCanvas.getContext('2d');

  function renderLabel(depthMeters) {
    labelCtx.clearRect(0, 0, 512, 160);

    // Glowing dark translucent background card
    labelCtx.fillStyle = 'rgba(9, 14, 20, 0.86)';
    labelCtx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    labelCtx.lineWidth = 2;
    labelCtx.beginPath();
    labelCtx.roundRect(6, 6, 500, 148, 12);
    labelCtx.fill();
    labelCtx.stroke();

    // Indicator dot
    labelCtx.fillStyle = '#10b981';
    labelCtx.beginPath();
    labelCtx.arc(32, 44, 10, 0, Math.PI * 2);
    labelCtx.fill();

    // Instrument Title
    labelCtx.fillStyle = '#e8eef2';
    labelCtx.font = '600 24px "JetBrains Mono", monospace';
    labelCtx.fillText('PROFILING POD', 54, 52);

    // Live Depth Metric
    labelCtx.fillStyle = '#9fd3e6';
    labelCtx.font = '700 34px "JetBrains Mono", monospace';
    labelCtx.fillText(`DEPTH ${depthMeters.toFixed(1)} m`, 28, 116);
  }

  renderLabel(0.0);
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.minFilter = THREE.LinearFilter;

  // The label always faces the lens, and is only shown while the pod is out on its line.
  const labelMat = new THREE.SpriteMaterial({ map: labelTexture, transparent: true, depthWrite: false, fog: false });
  const labelMesh = new THREE.Sprite(labelMat);
  labelMesh.scale.set(1.5, 0.47, 1);
  labelMesh.position.set(1.3, 0.36, 0);
  labelMesh.visible = false;
  sondeGroup.add(labelMesh);

  // Optical leader line connecting callout tag to titanium sonde collar
  const leaderGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0.25, 0.22, 0),
    new THREE.Vector3(0.42, 0.36, 0),
    new THREE.Vector3(0.56, 0.36, 0)
  ]);
  const leaderMat = new THREE.LineBasicMaterial({ color: 0xdfe7ec, transparent: true, opacity: 0.5 });
  const leaderLine = new THREE.Line(leaderGeo, leaderMat);
  leaderLine.visible = false;
  sondeGroup.add(leaderLine);

  // 3. Flexible Multi-Segment Winch Cable (Hydrodynamic Catenary under tension & current drag)
  const cableSegments = 32;
  const cablePoints = [];
  for (let ci = 0; ci <= cableSegments; ci++) {
    cablePoints.push(new THREE.Vector3(0, -ci * 0.25, 0));
  }
  const cableGeo = new THREE.BufferGeometry().setFromPoints(cablePoints);
  const cableMat = new THREE.LineBasicMaterial({
    color: 0xd6d0bb,
    transparent: true,
    opacity: 0.9
  });
  const cableMesh = new THREE.Line(cableGeo, cableMat);

  // The line as a body, at its true 0.8 mm: it has a width when the lens is close. The thin line
  // above carries the same points and keeps it visible from further off, where the body is less
  // than a pixel.
  const ROPE_SIDES = 5;
  const ROPE_RADIUS = 0.4 * MM;
  const ropePositions = new Float32Array((cableSegments + 1) * ROPE_SIDES * 3);
  const ropeNormals = new Float32Array((cableSegments + 1) * ROPE_SIDES * 3);
  const ropeIndices = [];
  for (let ring = 0; ring < cableSegments; ring++) {
    for (let side = 0; side < ROPE_SIDES; side++) {
      const a = ring * ROPE_SIDES + side;
      const b = ring * ROPE_SIDES + ((side + 1) % ROPE_SIDES);
      const c = a + ROPE_SIDES;
      const d = b + ROPE_SIDES;
      ropeIndices.push(a, b, c, b, d, c);
    }
  }
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.BufferAttribute(ropePositions, 3));
  ropeGeo.setAttribute('normal', new THREE.BufferAttribute(ropeNormals, 3));
  ropeGeo.setIndex(ropeIndices);
  const ropeMesh = new THREE.Mesh(
    ropeGeo,
    new THREE.MeshStandardMaterial({ color: 0xd6d0bb, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide }),
  );
  ropeMesh.name = 'tether_body';
  ropeMesh.frustumCulled = false;

  const _ropeTangent = new THREE.Vector3();
  const _ropeSideA = new THREE.Vector3();
  const _ropeSideB = new THREE.Vector3();
  const _ropeRef = new THREE.Vector3();
  function updateRope(nodes, count) {
    for (let i = 0; i < count; i++) {
      const before = Math.max(0, i - 1) * 3;
      const after = Math.min(count - 1, i + 1) * 3;
      _ropeTangent.set(nodes[after] - nodes[before], nodes[after + 1] - nodes[before + 1], nodes[after + 2] - nodes[before + 2]);
      if (_ropeTangent.lengthSq() < 1e-10) _ropeTangent.set(0, -1, 0);
      _ropeTangent.normalize();
      _ropeRef.set(Math.abs(_ropeTangent.x) > 0.9 ? 0 : 1, 0, Math.abs(_ropeTangent.x) > 0.9 ? 1 : 0);
      _ropeSideA.crossVectors(_ropeTangent, _ropeRef).normalize();
      _ropeSideB.crossVectors(_ropeTangent, _ropeSideA);
      for (let side = 0; side < ROPE_SIDES; side++) {
        const angle = (side / ROPE_SIDES) * Math.PI * 2;
        const cosine = Math.cos(angle);
        const sine = Math.sin(angle);
        const nx = _ropeSideA.x * cosine + _ropeSideB.x * sine;
        const ny = _ropeSideA.y * cosine + _ropeSideB.y * sine;
        const nz = _ropeSideA.z * cosine + _ropeSideB.z * sine;
        const index = (i * ROPE_SIDES + side) * 3;
        ropePositions[index] = nodes[i * 3] + nx * ROPE_RADIUS;
        ropePositions[index + 1] = nodes[i * 3 + 1] + ny * ROPE_RADIUS;
        ropePositions[index + 2] = nodes[i * 3 + 2] + nz * ROPE_RADIUS;
        ropeNormals[index] = nx;
        ropeNormals[index + 1] = ny;
        ropeNormals[index + 2] = nz;
      }
    }
    ropeGeo.attributes.position.needsUpdate = true;
    ropeGeo.attributes.normal.needsUpdate = true;
  }

  // 4. Marks of the cast: one small bead for every metre the pod has travelled.
  const trailGroup = new THREE.Group();
  const maxTrailPoints = 24;
  const trailMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
    maxTrailPoints,
  );
  trailMesh.name = 'cast_marks';
  trailMesh.count = 0;
  trailMesh.frustumCulled = false;
  trailGroup.add(trailMesh);
  const _trailMatrix = new THREE.Matrix4();
  const _trailColor = new THREE.Color();

  trailGroup.add(ropeMesh);

  let trailIdx = 0;
  let lastTrailY = 0;
  let trailShown = false;
  let lastRenderedDepth = -999;

  const _tempExit = new THREE.Vector3();
  const _tempDocked = new THREE.Vector3();
  const _tempEyelet = new THREE.Vector3();
  const _hullDown = new THREE.Vector3();
  let sondeVelX = 0;
  let sondeVelZ = 0;

  // Discretized Lumped-Mass Verlet / PBD Catenary Cable Physics State (33 nodes)
  const NUM_NODES = cableSegments + 1; // 33
  const nodePos = new Float32Array(NUM_NODES * 3);
  const nodePrev = new Float32Array(NUM_NODES * 3);
  let cableSimInitialized = false;

  const _targetSondeQuat = new THREE.Quaternion();
  const _cableTangent = new THREE.Vector3(0, 1, 0);
  const _upVec = new THREE.Vector3(0, 1, 0);

  return {
    sondeGroup,
    cableMesh,
    trailGroup,
    update: (time, targetDepthMeters, buoyObj, currentFlow = { x: 0.45, z: 0.25 }, delta = 0.016) => {
      // 1. Everything hangs from the hull: where the line leaves the drum, and where the pod is stowed.
      const exitPos = buoyObj.getWinchExitWorldPosition(_tempExit);
      const dockedPos = buoyObj.getDockedWorldPosition(_tempDocked);
      const buoyQuat = buoyObj.buoyRoot.quaternion;

      const dt = Math.min(Math.max(delta, 0.002), 0.05);

      // Current flow vector & direction
      const flow = currentFlow || { x: 0.45, z: 0.25 };
      const cSpeed = Math.hypot(flow.x, flow.z);
      const dirX = cSpeed > 1e-4 ? flow.x / cSpeed : 0;
      const dirZ = cSpeed > 1e-4 ? flow.z / cSpeed : 0;
      // Perpendicular unit vector for transverse VIV strumming
      const perpX = -dirZ;
      const perpZ = dirX;

      // 2. Stowed, or on its way out of the tube: the tube holds the pod on the axis of the hull,
      // so it moves with the hull, lower by the line that has been paid out.
      if (targetDepthMeters <= IN_TUBE_M) {
        sondeGroup.position.copy(dockedPos);
        if (buoyQuat) {
          sondeGroup.quaternion.copy(buoyQuat);
          _hullDown.set(0, -1, 0).applyQuaternion(buoyQuat);
        } else {
          sondeGroup.rotation.set(0, 0, 0);
          _hullDown.set(0, -1, 0);
        }
        sondeGroup.position.addScaledVector(_hullDown, Math.max(0, targetDepthMeters) * UNITS_PER_METRE);
        sondeVelX = 0;
        sondeVelZ = 0;

        sondeGroup.updateMatrixWorld(true);
        _tempEyelet.set(0, EYE, 0).applyMatrix4(sondeGroup.matrixWorld);

        // Reset all nodes in straight line between exit and eyelet
        for (let i = 0; i < NUM_NODES; i++) {
          const s = i / (NUM_NODES - 1);
          const nx = exitPos.x + (_tempEyelet.x - exitPos.x) * s;
          const ny = exitPos.y + (_tempEyelet.y - exitPos.y) * s;
          const nz = exitPos.z + (_tempEyelet.z - exitPos.z) * s;
          nodePos[i * 3] = nx;
          nodePos[i * 3 + 1] = ny;
          nodePos[i * 3 + 2] = nz;
          nodePrev[i * 3] = nx;
          nodePrev[i * 3 + 1] = ny;
          nodePrev[i * 3 + 2] = nz;
        }
        cableSimInitialized = true;
      } else {
        // 3. Deployed state (>0 m):
        // Depth (y) comes from the winch state
        // Depth is drawn at the scale of the hull: one metre of line is 7.8 units.
        const profilingDrop = Math.min(targetDepthMeters, CONFIG.LINE_CAST_M) * UNITS_PER_METRE;
        const targetWorldY = dockedPos.y - profilingDrop;

        // Decoupled vertical heave dynamics: sonde descends at winch payout speed, damped
        const wanted = (targetWorldY - sondeGroup.position.y) * 0.14;
        const mostThisFrame = 1.5 * UNITS_PER_METRE * dt; // the picture never runs ahead of the winch by more
        sondeGroup.position.y += Math.max(-mostThisFrame, Math.min(mostThisFrame, wanted));

        // Decoupled trailing lag under current drag
        // Line out: what is paid out for this depth, plus the short length that runs from the
        // winch down the cradle tube to the bail of the parked pod.
        const parkedLine = Math.max(0.05, exitPos.y - (dockedPos.y + EYE));
        const tetherDeployed = (profilingDrop + parkedLine) * 1.01;
        const maxAllowedLag = tetherDeployed * 0.35;
        // Bounded lag: proportional to depth and current speed
        // The pod trails down-current: about six degrees off the plumb line in a 10 cm/s current.
        // Only the line below the mouth of the tube is free to trail.
        const freeDrop = Math.max(0, profilingDrop - IN_TUBE_M * UNITS_PER_METRE);
        const trailOffset = Math.min(maxAllowedLag, freeDrop * cSpeed * 1.05);

        const targetX = exitPos.x + dirX * trailOffset;
        const targetZ = exitPos.z + dirZ * trailOffset;

        // Critically damped horizontal tracking (zeta = 1.0, no overshoot)
        const omega = 4.2;
        const fX = -omega * omega * (sondeGroup.position.x - targetX) - 2 * omega * sondeVelX;
        const fZ = -omega * omega * (sondeGroup.position.z - targetZ) - 2 * omega * sondeVelZ;
        sondeVelX += fX * dt;
        sondeVelZ += fZ * dt;
        sondeGroup.position.x += sondeVelX * dt;
        sondeGroup.position.z += sondeVelZ * dt;

        // Strict clamp: never detach or exceed max tether lag
        const dx = sondeGroup.position.x - exitPos.x;
        const dz = sondeGroup.position.z - exitPos.z;
        const hDist = Math.hypot(dx, dz);
        if (hDist > maxAllowedLag) {
          const ratio = maxAllowedLag / hDist;
          sondeGroup.position.x = exitPos.x + dx * ratio;
          sondeGroup.position.z = exitPos.z + dz * ratio;
          sondeVelX *= 0.5;
          sondeVelZ *= 0.5;
        }

        // Get eyelet world position
        sondeGroup.updateMatrixWorld(true);
        _tempEyelet.set(0, EYE, 0).applyMatrix4(sondeGroup.matrixWorld);

        // Initialize cable nodes if needed
        if (!cableSimInitialized) {
          for (let i = 0; i < NUM_NODES; i++) {
            const s = i / (NUM_NODES - 1);
            nodePos[i * 3] = exitPos.x + (_tempEyelet.x - exitPos.x) * s;
            nodePos[i * 3 + 1] = exitPos.y + (_tempEyelet.y - exitPos.y) * s;
            nodePos[i * 3 + 2] = exitPos.z + (_tempEyelet.z - exitPos.z) * s;
            nodePrev[i * 3] = nodePos[i * 3];
            nodePrev[i * 3 + 1] = nodePos[i * 3 + 1];
            nodePrev[i * 3 + 2] = nodePos[i * 3 + 2];
          }
          cableSimInitialized = true;
        }

        // 4. Elastic Lumped-Mass Verlet Integration with Morison Hydrodynamic Drag & VIV Strumming
        const segRestLen = tetherDeployed / (NUM_NODES - 1);
        const cableDamping = 0.965; // Seawater viscous drag damping
        const vivFreq = 2.65; // Strouhal shedding frequency (f = St * U / D ~ 0.20 * 0.16 / 0.012)
        const vivPhase = time * Math.PI * 2 * vivFreq;

        // Pin Node 0 to exitPos
        nodePos[0] = exitPos.x;
        nodePos[1] = exitPos.y;
        nodePos[2] = exitPos.z;

        // Pin Node 32 to eyeletPos
        nodePos[(NUM_NODES - 1) * 3] = _tempEyelet.x;
        nodePos[(NUM_NODES - 1) * 3 + 1] = _tempEyelet.y;
        nodePos[(NUM_NODES - 1) * 3 + 2] = _tempEyelet.z;

        // Verlet integration for internal nodes 1..31
        for (let i = 1; i < NUM_NODES - 1; i++) {
          const idx = i * 3;
          const px = nodePos[idx];
          const py = nodePos[idx + 1];
          const pz = nodePos[idx + 2];
          const oldPx = nodePrev[idx];
          const oldPy = nodePrev[idx + 1];
          const oldPz = nodePrev[idx + 2];

          // Depth-stratified current flow attenuation (Ekman profile)
          const depthRatio = Math.min(1.0, Math.max(0.0, -py / (40.0 * UNITS_PER_METRE)));
          const currentFactor = 1.0 - depthRatio * 0.65; // Stronger at surface, slowing deeper
          const curVx = flow.x * currentFactor;
          const curVz = flow.z * currentFactor;

          // Transverse Vortex-Induced Vibration (VIV strumming)
          // Standing wave envelope: zero at endpoints (i=0, i=32), peak at middle
          const standingWave = Math.sin((i / (NUM_NODES - 1)) * Math.PI);
          const vivAmp = 0.032 * standingWave * Math.min(1.0, cSpeed * 2.0);
          const vivOffset = Math.sin(vivPhase + i * 0.42) * vivAmp;

          // Acceleration: Submerged negative buoyancy (-g_sub) + Morison current drag
          const ax = curVx * 1.8;
          const ay = -0.45; // Submerged cable weight in seawater (negative buoyancy)
          const az = curVz * 1.8;

          const nextX = px + (px - oldPx) * cableDamping + ax * dt * dt + perpX * vivOffset * dt;
          const nextY = py + (py - oldPy) * cableDamping + ay * dt * dt;
          const nextZ = pz + (pz - oldPz) * cableDamping + az * dt * dt + perpZ * vivOffset * dt;

          nodePrev[idx] = px;
          nodePrev[idx + 1] = py;
          nodePrev[idx + 2] = pz;

          // A line under load lies close to the straight run between its ends; what is left over
          // is its bow in the current and its strumming.
          const share = i / (NUM_NODES - 1);
          const chordX = exitPos.x + (_tempEyelet.x - exitPos.x) * share;
          const chordY = exitPos.y + (_tempEyelet.y - exitPos.y) * share;
          const chordZ = exitPos.z + (_tempEyelet.z - exitPos.z) * share;
          nodePos[idx] = nextX + (chordX - nextX) * 0.22;
          nodePos[idx + 1] = nextY + (chordY - nextY) * 0.22;
          nodePos[idx + 2] = nextZ + (chordZ - nextZ) * 0.22;
        }

        // PBD Distance Constraint Relaxation (3 iterations for stable catenary curve)
        const PBD_ITERATIONS = 3;
        for (let iter = 0; iter < PBD_ITERATIONS; iter++) {
          // Re-enforce endpoints
          nodePos[0] = exitPos.x;
          nodePos[1] = exitPos.y;
          nodePos[2] = exitPos.z;
          nodePos[(NUM_NODES - 1) * 3] = _tempEyelet.x;
          nodePos[(NUM_NODES - 1) * 3 + 1] = _tempEyelet.y;
          nodePos[(NUM_NODES - 1) * 3 + 2] = _tempEyelet.z;

          for (let i = 0; i < NUM_NODES - 1; i++) {
            const idxA = i * 3;
            const idxB = (i + 1) * 3;

            const dx = nodePos[idxB] - nodePos[idxA];
            const dy = nodePos[idxB + 1] - nodePos[idxA + 1];
            const dz = nodePos[idxB + 2] - nodePos[idxA + 2];
            const dist = Math.hypot(dx, dy, dz);

            if (dist > 1e-5) {
              const diff = (dist - segRestLen) / dist;
              // If node A is pinned (index 0), node B takes all correction
              if (i === 0) {
                nodePos[idxB] -= dx * diff;
                nodePos[idxB + 1] -= dy * diff;
                nodePos[idxB + 2] -= dz * diff;
              } else if (i === NUM_NODES - 2) {
                // Node B is pinned (last node), node A takes all correction
                nodePos[idxA] += dx * diff;
                nodePos[idxA + 1] += dy * diff;
                nodePos[idxA + 2] += dz * diff;
              } else {
                // Both internal nodes share correction equally
                nodePos[idxA] += dx * diff * 0.5;
                nodePos[idxA + 1] += dy * diff * 0.5;
                nodePos[idxA + 2] += dz * diff * 0.5;
                nodePos[idxB] -= dx * diff * 0.5;
                nodePos[idxB + 1] -= dy * diff * 0.5;
                nodePos[idxB + 2] -= dz * diff * 0.5;
              }
            }
          }
        }

        // Re-enforce endpoints exactly
        nodePos[0] = exitPos.x;
        nodePos[1] = exitPos.y;
        nodePos[2] = exitPos.z;
        nodePos[(NUM_NODES - 1) * 3] = _tempEyelet.x;
        nodePos[(NUM_NODES - 1) * 3 + 1] = _tempEyelet.y;
        nodePos[(NUM_NODES - 1) * 3 + 2] = _tempEyelet.z;

        // 5. Decouple Sonde Orientation: Align with Cable End Tangent Vector
        // Compute tangent vector between Node 31 and Node 32 (pointing upwards along cable towards buoy)
        const tIdxA = (NUM_NODES - 2) * 3;
        const tIdxB = (NUM_NODES - 1) * 3;
        _cableTangent.set(
          nodePos[tIdxA] - nodePos[tIdxB],
          nodePos[tIdxA + 1] - nodePos[tIdxB + 1],
          nodePos[tIdxA + 2] - nodePos[tIdxB + 2]
        );
        if (_cableTangent.lengthSq() > 1e-4) {
          _cableTangent.normalize();
          // Sonde local +Y axis points towards cable tangent (upward into cable boot)
          _targetSondeQuat.setFromUnitVectors(_upVec, _cableTangent);
          sondeGroup.quaternion.slerp(_targetSondeQuat, 0.12);
        }

        // Recompute true eyelet world position with the updated orientation and pin final node
        sondeGroup.updateMatrixWorld(true);
        _tempEyelet.set(0, EYE, 0).applyMatrix4(sondeGroup.matrixWorld);

        nodePos[(NUM_NODES - 1) * 3] = _tempEyelet.x;
        nodePos[(NUM_NODES - 1) * 3 + 1] = _tempEyelet.y;
        nodePos[(NUM_NODES - 1) * 3 + 2] = _tempEyelet.z;
      }

      // Write direct node positions to cable geometry buffer
      const cablePositions = cableGeo.attributes.position.array;
      for (let i = 0; i < NUM_NODES; i++) {
        cablePositions[i * 3] = nodePos[i * 3];
        cablePositions[i * 3 + 1] = nodePos[i * 3 + 1];
        cablePositions[i * 3 + 2] = nodePos[i * 3 + 2];
      }
      cableGeo.attributes.position.needsUpdate = true;
      updateRope(nodePos, NUM_NODES);

      // Real-time Depth HUD Billboard texture refresh
      // The label gives the depth of the probes under the surface: the line out, and the 0.17 m
      // they are already under the level of the sea when the pod is stowed in its dry tube.
      if (Math.abs(targetDepthMeters - lastRenderedDepth) > 0.08) {
        lastRenderedDepth = targetDepthMeters;
        renderLabel(targetDepthMeters + 0.17);
        labelTexture.needsUpdate = true;
      }

      const deployed = targetDepthMeters > IN_TUBE_M + 0.2;
      labelMesh.visible = deployed;
      leaderLine.visible = deployed;

      // Telemetry beacon LED blinking pulse
      ledMat.color.setHex((Math.sin(time * 6.0) > 0.3) ? 0x10b981 : 0x047857);

      // Record trail points
      if (!deployed && trailShown) {
        // Back in its tube: the marks of the last cast are cleared.
        trailMesh.count = 0;
        trailIdx = 0;
        trailShown = false;
      }
      // One mark every metre of the cast.
      if (deployed && Math.abs(sondeGroup.position.y - lastTrailY) > UNITS_PER_METRE) {
        trailShown = true;
        lastTrailY = sondeGroup.position.y;
        _trailMatrix.makeTranslation(sondeGroup.position.x, sondeGroup.position.y, sondeGroup.position.z);
        trailMesh.setMatrixAt(trailIdx, _trailMatrix);
        const depthRatio = Math.min(1.0, Math.max(0, -sondeGroup.position.y / (CONFIG.LINE_CAST_M * UNITS_PER_METRE)));
        _trailColor.setHSL(0.53 - depthRatio * 0.08, 0.5, 0.72 - depthRatio * 0.2);
        trailMesh.setColorAt(trailIdx, _trailColor);
        trailMesh.instanceMatrix.needsUpdate = true;
        if (trailMesh.instanceColor) trailMesh.instanceColor.needsUpdate = true;
        trailMesh.count = Math.min(maxTrailPoints, Math.max(trailMesh.count, trailIdx + 1));
        trailIdx = (trailIdx + 1) % maxTrailPoints;
      }
    }
  };
}
