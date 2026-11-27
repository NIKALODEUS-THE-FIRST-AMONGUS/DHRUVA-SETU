import * as THREE from 'three';
import { generateBrushedMetalMap, generatePCBTexture, generateBenthicBiofoulingMap, generateHeatingPadTexture } from './ProceduralTextures';
import { buildDhruvaHull } from './DhruvaHullVFX';
import { SEABED_Y } from './sceneScale';

/**
 * The buoy: hull DHRUVA-H2.3 afloat, its mooring, and the electronics shown on the inspection table.
 *
 * The hull, lid, solar panels, cap, cradle tube, winch and ring keel are built in DhruvaHullVFX.js
 * from the sizes of the Fusion model. This file hangs them on the groups the scene shows and hides,
 * moves the hull on the water, and keeps the electronics bay of the inspection view (Part B), which
 * is drawn apart from the hull and shown only there.
 *
 * The origin of the buoy is on its axis at the waterline.
 */
export function createAutonomousBuoy() {
  const buoyRoot = new THREE.Group();
  buoyRoot.name = "autonomousBuoyRoot";

  const hullGroup = new THREE.Group();
  const solarGroup = new THREE.Group();
  const mastGroup = new THREE.Group();
  const electronicsBayGroup = new THREE.Group();
  const winchGroup = new THREE.Group();
  const keelGroup = new THREE.Group();

  const hull = buildDhruvaHull({ hullGroup, solarGroup, mastGroup, winchGroup, keelGroup });
  const drumMesh = hull.drumMesh;

  // Textures of the electronics bay
  const brushedMetal = generateBrushedMetalMap();
  const pcbTex = generatePCBTexture();
  const heatingPadTex = generateHeatingPadTexture();

  // ════════════════════════════════════════════════════════════════════════
  // ELECTRONICS BAY OF THE INSPECTION VIEW (shown on its own, with the hull put away)
  // ════════════════════════════════════════════════════════════════════════
  electronicsBayGroup.position.set(0, 0.08, 0.25);

  // Compact anodized mounting collar under chassis deck (fits strictly within bay, never breaches hull)
  const collarGeo = new THREE.CylinderGeometry(0.66, 0.66, 0.10, 32, 1, true);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.60,
    metalness: 0.80
  });
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.position.set(0, -0.40, 0);
  electronicsBayGroup.add(collarMesh);

  // Internal Aluminum Payload Mounting Standoff Chassis
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.85,
    roughness: 0.25,
    bumpMap: brushedMetal,
    bumpScale: 0.008
  });
  const chassisDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.04, 32), chassisMat);
  chassisDeck.position.y = -0.35;
  electronicsBayGroup.add(chassisDeck);

  // 4x Brass Hex Standoffs supporting the Motherboard
  const standoffMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.2 });
  const standoffGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.065, 6);
  [[-0.32, -0.31], [0.32, -0.31], [-0.32, 0.31], [0.32, 0.31]].forEach(([sx, sz]) => {
    const post = new THREE.Mesh(standoffGeo, standoffMat);
    post.position.set(sx, 0.045, sz + 0.05);
    electronicsBayGroup.add(post);
  });

  // A. Custom FR4 PCB Motherboard with Gold ENIG Traces & Silkscreen
  const pcbBoardGeo = new THREE.BoxGeometry(0.72, 0.025, 0.72);
  const pcbBoardMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    roughness: 0.32,
    metalness: 0.45
  });
  const pcbBoard = new THREE.Mesh(pcbBoardGeo, pcbBoardMat);
  pcbBoard.position.set(0, 0.08, 0.05);
  pcbBoard.userData = { subsystemId: 'pcb', name: 'Avionics Motherboard & Dual-Core Gateway' };
  electronicsBayGroup.add(pcbBoard);

  // B. ESP32-S3 Dual-Core SoC Module with Heat-spreader Shield
  const esp32CanGeo = new THREE.BoxGeometry(0.24, 0.035, 0.24);
  const esp32CanMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db, // Nickel RF shield can
    metalness: 0.95,
    roughness: 0.2
  });
  const esp32Can = new THREE.Mesh(esp32CanGeo, esp32CanMat);
  esp32Can.position.set(-0.16, 0.11, -0.06);
  esp32Can.name = "esp32_can";
  esp32Can.userData = { subsystemId: 'pcb', partId: 'esp32_s3', name: 'Avionics Motherboard & Dual-Core Gateway' };
  electronicsBayGroup.add(esp32Can);

  // ESP32 Chip Pins / Lead frame
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.95, roughness: 0.1 });
  const pinStripL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.012, 0.22), pinMat);
  pinStripL.position.set(-0.29, 0.10, -0.06);
  pinStripL.userData.partId = "esp32_s3";
  electronicsBayGroup.add(pinStripL);
  const pinStripR = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.012, 0.22), pinMat);
  pinStripR.position.set(-0.03, 0.10, -0.06);
  pinStripR.userData.partId = "esp32_s3";
  electronicsBayGroup.add(pinStripR);

  // Animated Telemetry Status LEDs on Motherboard
  // 1. SYS_OK (Breathing Green LED)
  const ledSysOkMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const ledSysOk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 8), ledSysOkMat);
  ledSysOk.position.set(-0.24, 0.11, 0.10);
  ledSysOk.userData.partId = "esp32_s3";
  electronicsBayGroup.add(ledSysOk);

  // 2. LORA_TX (Flashing Amber Burst LED)
  const ledLoraTxMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const ledLoraTx = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 8), ledLoraTxMat);
  ledLoraTx.position.set(-0.20, 0.11, 0.10);
  ledLoraTx.userData.partId = "esp32_s3";
  electronicsBayGroup.add(ledLoraTx);

  // 3. CTD_RX (Blinking Cyan Sensor Bus LED)
  const ledCtdRxMat = new THREE.MeshBasicMaterial({ color: 0x9fd3e6 });
  const ledCtdRx = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 8), ledCtdRxMat);
  ledCtdRx.position.set(-0.16, 0.11, 0.10);
  ledCtdRx.userData.partId = "esp32_s3";
  electronicsBayGroup.add(ledCtdRx);

  // C. LoRa SX1278 (433MHz) RF Transceiver Module
  const loraCanMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.8, roughness: 0.3 });
  const loraCan = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), loraCanMat);
  loraCan.position.set(0.18, 0.11, -0.06);
  loraCan.userData = { subsystemId: 'pcb', name: 'LoRa SX1278 433MHz Transceiver' };
  electronicsBayGroup.add(loraCan);

  // Brass Gold SMA 90-degree RF Connector
  const smaMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.95, roughness: 0.15 });
  const smaConnector = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), smaMat);
  smaConnector.rotation.x = Math.PI / 2;
  smaConnector.position.set(0.24, 0.11, 0.06);
  electronicsBayGroup.add(smaConnector);

  const smaNut = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 6), smaMat);
  smaNut.rotation.x = Math.PI / 2;
  smaNut.position.set(0.24, 0.11, 0.08);
  electronicsBayGroup.add(smaNut);

  // D. Physical 3D SMD Components on PCB
  // Electrolytic Power Decoupling Capacitors (Metallic silver cylinders with satin finish)
  const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 });
  const capTopMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.45 });
  for (let c = 0; c < 3; c++) {
    const capCan = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.055, 12), capMat);
    capCan.position.set(-0.28 + c * 0.06, 0.12, 0.20);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.005, 12), capTopMat);
    capTop.position.set(capCan.position.x, 0.15, capCan.position.z);
    electronicsBayGroup.add(capCan);
    electronicsBayGroup.add(capTop);
  }

  // Micro-SD Black Box Flash Memory Slot (Subsea CTD Mission Logging)
  const sdSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.008, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.3 })
  );
  sdSlot.position.set(0.28, 0.098, -0.22);
  sdSlot.name = "sd_card_slot";
  sdSlot.userData.partId = "sd_module";
  electronicsBayGroup.add(sdSlot);

  // TCXO 26MHz Temperature-Compensated Crystal Oscillator (Gold can)
  const tcxo = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.012, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.95, roughness: 0.15 })
  );
  tcxo.position.set(-0.06, 0.10, -0.18);
  electronicsBayGroup.add(tcxo);

  // Multi-pin Nylon Terminal Blocks (Off-white Molex engineering nylon headers)
  const molexMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.1 });
  const molex1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), molexMat);
  molex1.position.set(0.05, 0.11, 0.26);
  electronicsBayGroup.add(molex1);

  const molex2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.14), molexMat);
  molex2.position.set(-0.32, 0.11, -0.15);
  electronicsBayGroup.add(molex2);

  // MPPT Solar Charge Controller with Toroidal Inductor
  const mpptHeatSink = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.25 })
  );
  mpptHeatSink.position.set(-0.16, 0.11, 0.20);
  mpptHeatSink.name = "mppt_heatsink";
  mpptHeatSink.userData.partId = "mppt_regulator";
  electronicsBayGroup.add(mpptHeatSink);

  const toroidGeo = new THREE.TorusGeometry(0.035, 0.015, 8, 20);
  const coilMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.2 });
  const toroidMesh = new THREE.Mesh(toroidGeo, coilMat);
  toroidMesh.rotation.x = Math.PI / 2;
  toroidMesh.position.set(-0.04, 0.11, 0.20);
  toroidMesh.name = "toroid_power_inductor";
  toroidMesh.userData.partId = "inductor";
  electronicsBayGroup.add(toroidMesh);

  // E. 4S2P LiFePO4 Subsea Battery Bank with CNC Anodized Enclosure Tray
  const batteryTrayMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b, // Dark anodized marine aluminum
    metalness: 0.8,
    roughness: 0.3,
    bumpMap: brushedMetal,
    bumpScale: 0.006
  });

  const batteryTray = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.28), batteryTrayMat);
  batteryTray.position.set(0.05, -0.20, -0.10);
  batteryTray.name = "battery_tray";
  batteryTray.userData = { subsystemId: 'battery', partId: 'battery_pack', name: '4S2P LiFePO4 Marine Battery Enclosure' };
  electronicsBayGroup.add(batteryTray);

  // Front viewing cutaway exposing cell insulated array
  const batteryWindowMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.20, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
  );
  batteryWindowMesh.position.set(0.05, -0.20, 0.035);
  batteryWindowMesh.userData.partId = "battery_pack";
  electronicsBayGroup.add(batteryWindowMesh);

  // Stainless steel tie-down retention brackets across battery tray
  const bracketMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
  for (let s = -1; s <= 1; s += 2) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.25, 0.29), bracketMat);
    strap.position.set(0.05 + s * 0.16, -0.20, -0.10);
    strap.name = s === -1 ? "retention_strap_l" : "retention_strap_r";
    strap.userData.partId = "retention_straps";
    electronicsBayGroup.add(strap);

    const thumbScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12), bracketMat);
    thumbScrew.position.set(0.05 + s * 0.16, -0.07, -0.10);
    thumbScrew.name = s === -1 ? "thumbscrew_l" : "thumbscrew_r";
    thumbScrew.userData.partId = "retention_straps";
    electronicsBayGroup.add(thumbScrew);
  }

  // Heavy-duty Marine Brass Terminal Studs (+12.8V and GND)
  const termPosStud = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 }));
  termPosStud.position.set(0.22, -0.065, 0.0);
  termPosStud.name = "term_pos_stud";
  termPosStud.userData.partId = "brass_terminals";
  electronicsBayGroup.add(termPosStud);
  const termPosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.015, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));
  termPosCap.position.set(0.22, -0.05, 0.0);
  termPosCap.name = "term_pos_cap";
  termPosCap.userData.partId = "brass_terminals";
  electronicsBayGroup.add(termPosCap);

  const termNegStud = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 }));
  termNegStud.position.set(-0.12, -0.065, 0.0);
  termNegStud.name = "term_neg_stud";
  termNegStud.userData.partId = "brass_terminals";
  electronicsBayGroup.add(termNegStud);
  const termNegCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.015, 12), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.5 }));
  termNegCap.position.set(-0.12, -0.05, 0.0);
  termNegCap.name = "term_neg_cap";
  termNegCap.userData.partId = "brass_terminals";
  electronicsBayGroup.add(termNegCap);

  // Smart BMS Balancing Controller
  const bmsMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.4, metalness: 0.3 });
  const bmsBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.012), bmsMat);
  bmsBoard.position.set(0.05, -0.20, 0.045);
  bmsBoard.name = "bms_board";
  bmsBoard.userData = { subsystemId: 'battery', partId: 'battery_pack', name: '4S LiFePO4 Smart BMS Controller' };
  electronicsBayGroup.add(bmsBoard);

  const cellMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.25,
    metalness: 0.7,
    clearcoat: 0.6
  });
  const cellGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.22, 16);
  const batteryCells = [];

  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 2; col++) {
      const cell = new THREE.Mesh(cellGeo, cellMat);
      cell.position.set(col * 0.10 - 0.05, -0.20, row * 0.10 - 0.15);
      cell.name = `battery_cell_${batteryCells.length}`;
      cell.userData = { subsystemId: 'battery', partId: 'battery_pack', name: '4S2P LiFePO4 Polar Battery Bank' };
      electronicsBayGroup.add(cell);
      batteryCells.push(cell);
    }
  }

  // Inter-cell Copper Busbars
  const busbarMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.92, roughness: 0.15 });
  for (let b = 0; b < 3; b++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.006, 0.02), busbarMat);
    bar.position.set(-0.10 + b * 0.10, -0.085, -0.15);
    bar.name = `busbar_${b}`;
    bar.userData.partId = "battery_pack";
    electronicsBayGroup.add(bar);
  }

  // F. Flexible Polyimide Kapton Heating Pads & Sub-Zero Thermal Anti-Freeze Core
  const heaterGroup = new THREE.Group();
  heaterGroup.name = "subZeroPTCHeater";

  // Flexible Kapton Heating Pad Material (OPAQUE so Three.js physical transmission samples it cleanly)
  const heatingPadMat = new THREE.MeshStandardMaterial({
    map: heatingPadTex,
    roughness: 0.32,
    metalness: 0.35,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -1.0,
    polygonOffsetUnits: -2.0
  });

  // 1. Battery Pack Flexible Heating Pad Jacket (Thermal bed and rear cradle, leaving cells visible)
  const batteryHeaterPad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.008, 0.22), heatingPadMat);
  batteryHeaterPad.position.set(0.00, -0.314, -0.10);
  batteryHeaterPad.name = "battery_heater_pad";
  batteryHeaterPad.userData = { subsystemId: 'heater', partId: 'kapton_pads', name: 'Flexible Polyimide Kapton Battery Heating Pad (-40°C)' };
  heaterGroup.add(batteryHeaterPad);

  const batteryHeaterBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.20, 0.008), heatingPadMat);
  batteryHeaterBack.position.set(0.00, -0.21, -0.204);
  batteryHeaterBack.name = "battery_heater_back";
  batteryHeaterBack.userData = { subsystemId: 'heater', partId: 'kapton_pads', name: 'Flexible Polyimide Kapton Battery Heating Pad (-40°C)' };
  heaterGroup.add(batteryHeaterBack);

  // 2. Chassis Under-Deck Heating Pad (Offset 2mm above deck surface to eliminate coplanar z-fighting)
  const chassisHeaterPad = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.004, 0.55), heatingPadMat);
  chassisHeaterPad.position.set(0, -0.328, 0.05); // Deck top is at y = -0.33, pad rests cleanly above it
  chassisHeaterPad.name = "chassis_heater_pad";
  chassisHeaterPad.userData = { subsystemId: 'heater', partId: 'kapton_pads', name: 'Avionics Deck Thermal Anti-Freeze Heating Pad' };
  heaterGroup.add(chassisHeaterPad);

  // 3. Copper heat-pipe running along the battery tray
  const heaterBlockMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.25 });
  const heatPipeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.32, 12);
  const heatPipe = new THREE.Mesh(heatPipeGeo, heaterBlockMat);
  heatPipe.rotation.z = Math.PI / 2.5;
  heatPipe.position.set(0.08, -0.18, 0.02);
  heatPipe.name = "copper_heat_pipe";
  heatPipe.userData = { subsystemId: 'heater', partId: 'kapton_pads', name: 'Sub-Zero PTC Thermal Anti-Freeze Core' };
  heaterGroup.add(heatPipe);

  // 4. Polar Thermal Active Status LED (Warm amber glow on PCB)
  const ledHeaterMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const ledHeater = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8), ledHeaterMat);
  ledHeater.position.set(-0.12, 0.11, 0.10);
  ledHeater.name = "led_heater";
  ledHeater.userData = { subsystemId: 'heater', partId: 'kapton_pads', name: 'Polar Thermal Control Active Indicator' };
  heaterGroup.add(ledHeater);

  // 5. Heat Shimmer above Kapton Battery Pad (Phase 6B Thermal Visuals)
  const heatShimmerMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.y += sin(pos.x * 24.0 + uTime * 7.0) * 0.008 * uIntensity;
        pos.x += cos(pos.z * 20.0 + uTime * 6.0) * 0.005 * uIntensity;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      void main() {
        if (uIntensity <= 0.01) discard;
        float ripple = sin(vUv.x * 35.0 + uTime * 9.0) * cos(vUv.y * 30.0 - uTime * 7.0);
        float edgeFade = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x)
                       * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
        float alpha = edgeFade * (0.20 + 0.35 * ripple) * uIntensity;
        vec3 shimmerCol = mix(vec3(1.0, 0.60, 0.15), vec3(1.0, 0.95, 0.85), uIntensity * 0.6);
        gl_FragColor = vec4(shimmerCol, alpha);
      }
    `
  });
  const heatShimmerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.28), heatShimmerMat);
  heatShimmerMesh.rotation.x = -Math.PI / 2;
  heatShimmerMesh.position.set(0.05, -0.075, -0.10);
  heatShimmerMesh.name = "heat_shimmer_mesh";
  heaterGroup.add(heatShimmerMesh);

  electronicsBayGroup.add(heaterGroup);

  // ════════════════════════════════════════════════════════════════════════
  // 3B. REALISTIC 3D ORGANIC WIRING HARNESSES (Spline Tubes)
  // ════════════════════════════════════════════════════════════════════════
  function createCurvedWire(points, radius, colorHex) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const wireGeo = new THREE.TubeGeometry(curve, 28, radius, 8, false);
    const wireMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.35,
      metalness: 0.2
    });
    return new THREE.Mesh(wireGeo, wireMat);
  }

  // 1. High-Current Battery to MPPT / Gateway Power Harness (Red +12.8V, Black GND)
  const wireBatPos = createCurvedWire([
    [0.15, -0.08, -0.15],
    [0.22, -0.05, -0.08],
    [0.22, 0.04, 0.06],
    [0.12, 0.09, 0.16],
    [-0.05, 0.09, 0.22]
  ], 0.009, 0xef4444); // Silicone Red
  wireBatPos.name = "wire_bat_pos";
  wireBatPos.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireBatPos);

  const wireBatNeg = createCurvedWire([
    [-0.15, -0.08, -0.15],
    [-0.22, -0.04, -0.08],
    [-0.22, 0.04, 0.06],
    [-0.18, 0.09, 0.16],
    [-0.08, 0.09, 0.22]
  ], 0.009, 0x09090b); // Silicone Black
  wireBatNeg.name = "wire_bat_neg";
  wireBatNeg.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireBatNeg);

  // 2. Solar PV Infeed Wire Pair (Curving from Upper Dome through hull gland to MPPT)
  const wireSolar1 = createCurvedWire([
    [-0.20, 0.35, -0.10],
    [-0.22, 0.26, 0.05],
    [-0.18, 0.16, 0.18],
    [-0.12, 0.10, 0.24]
  ], 0.007, 0x475569); // Industrial Slate Silicone (avoids bloom specular blowout)
  wireSolar1.name = "wire_solar_1";
  wireSolar1.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireSolar1);

  const wireSolar2 = createCurvedWire([
    [-0.18, 0.35, -0.12],
    [-0.20, 0.26, 0.03],
    [-0.16, 0.16, 0.16],
    [-0.10, 0.10, 0.22]
  ], 0.007, 0x0284c7); // Solar Blue
  wireSolar2.name = "wire_solar_2";
  wireSolar2.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireSolar2);

  // 3. Winch Stepper Motor 4-Wire Loom (Routing from TMC2209 driver to bottom pass-through)
  const wireWinch1 = createCurvedWire([
    [-0.28, 0.09, -0.14],
    [-0.30, 0.02, -0.16],
    [-0.28, -0.15, -0.16],
    [-0.24, -0.32, -0.10]
  ], 0.006, 0xef4444); // Stepper Coil A+ (Red)
  wireWinch1.name = "wire_winch_1";
  wireWinch1.userData.partId = "wiring_harness";
  const wireWinch2 = createCurvedWire([
    [-0.26, 0.09, -0.14],
    [-0.28, 0.02, -0.16],
    [-0.26, -0.15, -0.16],
    [-0.22, -0.32, -0.10]
  ], 0.006, 0x10b981); // Stepper Coil A- (Green)
  wireWinch2.name = "wire_winch_2";
  wireWinch2.userData.partId = "wiring_harness";
  const wireWinch3 = createCurvedWire([
    [-0.24, 0.09, -0.14],
    [-0.26, 0.02, -0.16],
    [-0.24, -0.15, -0.16],
    [-0.20, -0.32, -0.10]
  ], 0.006, 0x9fd3e6); // Stepper Coil B+ (Cyan)
  wireWinch3.name = "wire_winch_3";
  wireWinch3.userData.partId = "wiring_harness";
  const wireWinch4 = createCurvedWire([
    [-0.22, 0.09, -0.14],
    [-0.24, 0.02, -0.16],
    [-0.22, -0.15, -0.16],
    [-0.18, -0.32, -0.10]
  ], 0.006, 0xfbbf24); // Stepper Coil B- (Yellow)
  wireWinch4.name = "wire_winch_4";
  wireWinch4.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireWinch1);
  electronicsBayGroup.add(wireWinch2);
  electronicsBayGroup.add(wireWinch3);
  electronicsBayGroup.add(wireWinch4);

  // 4. RG-316 RF Coaxial Cable (Curving with 90° brass SMA bend up into mast feed)
  const wireCoax = createCurvedWire([
    [0.24, 0.11, 0.08],
    [0.26, 0.16, 0.04],
    [0.24, 0.28, -0.04],
    [0.15, 0.42, -0.08],
    [0.08, 0.55, -0.02]
  ], 0.006, 0x78716c); // Braided Gold/Brown Sheath
  wireCoax.name = "wire_coax";
  wireCoax.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireCoax);

  // 5. Sensor Bus Twisted Pair to Slip Ring (Green/Yellow I2C telemetry)
  const wireI2C_A = createCurvedWire([
    [0.08, 0.09, 0.24],
    [0.14, 0.02, 0.22],
    [0.18, -0.14, 0.16],
    [0.18, -0.32, 0.08]
  ], 0.005, 0x10b981);
  wireI2C_A.name = "wire_i2c_a";
  wireI2C_A.userData.partId = "wiring_harness";
  const wireI2C_B = createCurvedWire([
    [0.10, 0.09, 0.24],
    [0.16, 0.02, 0.22],
    [0.20, -0.14, 0.16],
    [0.20, -0.32, 0.08]
  ], 0.005, 0xf59e0b);
  wireI2C_B.name = "wire_i2c_b";
  wireI2C_B.userData.partId = "wiring_harness";
  electronicsBayGroup.add(wireI2C_A);
  electronicsBayGroup.add(wireI2C_B);


  // ════════════════════════════════════════════════════════════════════════
  // 7. KEVLAR MOORING TETHER & SEABED CLUMP ANCHOR BLOCK
  // ════════════════════════════════════════════════════════════════════════
  const mooringGroup = new THREE.Group();
  mooringGroup.name = "kevlarMooringAssembly";

  // Heavy 350 kg Cast-Iron Sinker Block at Seabed (y = -48m) with Antarctic Benthic Biofouling
  const anchorY = SEABED_Y + 0.6;
  const benthicBioMap = generateBenthicBiofoulingMap();

  const anchorMat = new THREE.MeshStandardMaterial({
    color: 0x22303c,
    map: benthicBioMap,
    bumpMap: benthicBioMap,
    bumpScale: 0.02,
    metalness: 0.35,
    roughness: 0.82
  });

  const anchorBlock = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 2.4), anchorMat);
  anchorBlock.position.set(0, anchorY, 0);
  anchorBlock.castShadow = true;
  anchorBlock.receiveShadow = true;
  anchorBlock.name = "anchor_block";
  anchorBlock.userData = { subsystemId: 'mooring', partId: 'tether', name: '350kg Cast-Iron Clump Anchor (Benthic Biofouling)' };
  mooringGroup.add(anchorBlock);

  // Anti-drag Seabed Mud Flukes (digging teeth)
  for (let i = 0; i < 4; i++) {
    const flukeAngle = (i / 4) * Math.PI * 2;
    const fluke = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 0.9, 4),
      anchorMat
    );
    fluke.rotation.z = Math.PI;
    fluke.position.set(Math.cos(flukeAngle) * 1.35, anchorY - 0.45, Math.sin(flukeAngle) * 1.35);
    mooringGroup.add(fluke);
  }

  // The sea floor itself, with its stones, is drawn with the pod (CTDSondeVFX.js).

  // Anchor recovery bail & acoustic release canister
  const releaseCanister = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.9, 16),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.25 })
  );
  releaseCanister.position.set(0, anchorY + 1.1, 0);
  releaseCanister.name = "release_canister";
  releaseCanister.userData = { subsystemId: 'mooring', partId: 'tether', name: 'Acoustic Release Transponder' };
  mooringGroup.add(releaseCanister);

  // Golden-Yellow High-Visibility Kevlar-29 Braided Mooring Line
  const tetherSegments = 32;
  const tetherPoints = [];
  for (let i = 0; i <= tetherSegments; i++) {
    const t = i / tetherSegments;
    tetherPoints.push(new THREE.Vector3(0, anchorY + t * (-anchorY), 0));
  }
  const tetherGeo = new THREE.BufferGeometry().setFromPoints(tetherPoints);
  const tetherMat = new THREE.LineBasicMaterial({
    color: 0xeab308, // High-visibility Kevlar gold
    linewidth: 3
  });
  const tetherLine = new THREE.Line(tetherGeo, tetherMat);
  tetherLine.name = "tether_line";
  tetherLine.userData.partId = "tether";
  mooringGroup.add(tetherLine);

  buoyRoot.add(hullGroup);
  buoyRoot.add(solarGroup);
  buoyRoot.add(mastGroup);
  buoyRoot.add(electronicsBayGroup);
  buoyRoot.add(winchGroup);
  buoyRoot.add(keelGroup);
  electronicsBayGroup.visible = false;
  // Nothing in the bay moves: its matrices are worked out once, not sixty times a second.
  electronicsBayGroup.traverse((object) => {
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  mooringGroup.traverse((object) => {
    if (object.isMesh) {
      object.updateMatrix();
      object.matrixAutoUpdate = false;
    }
  });

  // ── How the hull answers the sea ──
  // Heave: 12.9 kg on a waterplane of 0.075 m² gives a stiffness of 0.73 N/mm and, with the water
  // that moves with the hull, a period near one second. Roll: a metacentric height of 105 mm and the
  // ring keel far below give a period near two seconds. Both are lightly damped, as a small hull is.
  const HEAVE_RATE = (2 * Math.PI) / 0.95;
  const HEAVE_STIFFNESS = HEAVE_RATE * HEAVE_RATE;
  const HEAVE_DAMPING = 2 * 0.38 * HEAVE_RATE;
  const ROLL_RATE = (2 * Math.PI) / 1.8;
  const ROLL_STIFFNESS = ROLL_RATE * ROLL_RATE;
  const ROLL_DAMPING = 2 * 0.3 * ROLL_RATE;
  // The mooring is soft: it lets the hull lie a little down-current and brings it back slowly.
  const MOORING_STIFFNESS = 3.2;
  const MOORING_DAMPING = 1.95;

  let surgePos = 0.0;
  let surgeVel = 0.0;
  let swayPos = 0.0;
  let swayVel = 0.0;
  let heavePos = 0.0;
  let heaveVel = 0.0;
  let pitchAngle = 0.0;
  let pitchVel = 0.0;
  let rollAngle = 0.0;
  let rollVel = 0.0;
  let yawAngle = 0.0;
  let rideWaves = 1.0;
  let hydroAccumulator = 0.0;
  const FIXED_STEP = 1.0 / 60.0;
  const MAX_SUBSTEPS = 3;
  const _mooringTop = new THREE.Vector3();

  const interactiveMeshes = [
    pcbBoard,
    esp32Can,
    loraCan,
    batteryHeaterPad,
    chassisHeaterPad,
    drumMesh,
    hull.bell,
    hull.mooringEye,
    anchorBlock,
    releaseCanister,
    ...hull.solarPatches,
    ...batteryCells
  ];

  return {
    buoyRoot,
    mooringGroup,
    hullGroup,
    solarGroup,
    mastGroup,
    electronicsBayGroup,
    winchGroup,
    keelGroup,
    drumMesh,
    acrylicWindow: null,
    interactiveMeshes,
    insideGroup: hull.inside,
    // The matrix of the hull is brought up to date once a frame, in `update`; these only read it.
    getWinchExitWorldPosition: (target = new THREE.Vector3()) => target.copy(hull.winchExit).applyMatrix4(buoyRoot.matrixWorld),
    getDockedWorldPosition: (target = new THREE.Vector3()) => target.copy(hull.podDocked).applyMatrix4(buoyRoot.matrixWorld),
    getTubeMouthWorldPosition: (target = new THREE.Vector3()) => target.copy(hull.tubeMouth).applyMatrix4(buoyRoot.matrixWorld),
    update: (time, waveElevation, waveSurgeX = 0, waveSurgeZ = 0, explodedFactor = 0, targetPitch = 0, targetRoll = 0, isBursting = false, delta = 0.016, currentFlow = { x: 0.0, z: 0.0 }, isInspecting = false, heaterState = null) => {
      // ════════════════════════════════════════════════════════════════════════
      // 1. THE HULL ON THE WATER (fixed steps of 1/60 s, so it behaves the same at any frame rate)
      // ════════════════════════════════════════════════════════════════════════
      const clampedDelta = Math.min(Math.max(delta, 0.001), 0.05);
      hydroAccumulator += clampedDelta;

      let subSteps = 0;
      while (hydroAccumulator >= FIXED_STEP && subSteps < MAX_SUBSTEPS) {
        const dt = FIXED_STEP;

        // Along the surface: the current sets the hull down-stream against the mooring.
        const surgeForce = (currentFlow.x * 2.4 - surgePos) * MOORING_STIFFNESS;
        surgeVel += (surgeForce - surgeVel * MOORING_DAMPING) * dt;
        surgePos += surgeVel * dt;
        const swayForce = (currentFlow.z * 2.4 - swayPos) * MOORING_STIFFNESS;
        swayVel += (swayForce - swayVel * MOORING_DAMPING) * dt;
        swayPos += swayVel * dt;

        // Up and down: buoyancy pulls the hull to the surface that passes under it.
        heaveVel += ((waveElevation - heavePos) * HEAVE_STIFFNESS - heaveVel * HEAVE_DAMPING) * dt;
        heavePos += heaveVel * dt;

        // Leaning: the hull follows the slope of the water; the pull of the mooring adds a little.
        const mooringPitch = currentFlow.z * 0.1;
        const mooringRoll = -currentFlow.x * 0.1;
        pitchVel += ((targetPitch + mooringPitch - pitchAngle) * ROLL_STIFFNESS - pitchVel * ROLL_DAMPING) * dt;
        pitchAngle += pitchVel * dt;
        rollVel += ((targetRoll + mooringRoll - rollAngle) * ROLL_STIFFNESS - rollVel * ROLL_DAMPING) * dt;
        rollAngle += rollVel * dt;

        // On the inspection table the hull is held still.
        if (isInspecting) {
          pitchVel *= 0.05;
          rollVel *= 0.05;
          pitchAngle *= 0.40;
          rollAngle *= 0.40;
          surgeVel *= 0.05;
          swayVel *= 0.05;
          heaveVel *= 0.05;
          surgePos *= 0.70;
          swayPos *= 0.70;
          heavePos *= 0.70;
        }
        rideWaves += ((isInspecting ? 0.0 : 1.0) - rideWaves) * Math.min(1.0, dt * 4.0);

        // The mooring eye is on one side of the ring keel, so the hull swings to lie along the current.
        const flowHeading = Math.atan2(currentFlow.x, currentFlow.z);
        let swing = flowHeading - yawAngle;
        swing = Math.atan2(Math.sin(swing), Math.cos(swing));
        yawAngle += swing * Math.min(1.0, dt * 0.35);

        hydroAccumulator -= FIXED_STEP;
        subSteps++;
      }

      if (subSteps >= MAX_SUBSTEPS) {
        hydroAccumulator = 0;
      }

      // The water that carries the hull also moves it to and fro with every wave.
      buoyRoot.position.x = surgePos + waveSurgeX * rideWaves;
      buoyRoot.position.z = swayPos + waveSurgeZ * rideWaves;
      buoyRoot.position.y = heavePos;
      buoyRoot.rotation.x = pitchAngle;
      buoyRoot.rotation.z = rollAngle;
      buoyRoot.rotation.y = yawAngle;
      // Where the hull is now, for everything that hangs from it (tether, pod, mooring).
      buoyRoot.updateMatrix();
      if (buoyRoot.parent) buoyRoot.matrixWorld.multiplyMatrices(buoyRoot.parent.matrixWorld, buoyRoot.matrix);
      else buoyRoot.matrixWorld.copy(buoyRoot.matrix);

      // ════════════════════════════════════════════════════════════════════════
      // 2. OPENED-UP VIEW: the lid lifts off, the winch deck rises, the keel is lowered
      // ════════════════════════════════════════════════════════════════════════
      const lift = explodedFactor * 2.3;
      hull.lidGroup.position.y = lift;
      solarGroup.position.y = lift;
      mastGroup.position.y = lift + explodedFactor * 0.7;
      winchGroup.position.y = explodedFactor * 0.95;
      keelGroup.position.y = -explodedFactor * 1.2;

      // ════════════════════════════════════════════════════════════════════════
      // 3. MOORING LINE from the anchor to the eye on the ring keel, bowed by the current
      // ════════════════════════════════════════════════════════════════════════
      if (!isInspecting) {
        _mooringTop.copy(hull.mooringPoint).applyMatrix4(buoyRoot.matrixWorld);
        const tetherPosAttr = tetherGeo.attributes.position;
        const tetherArr = tetherPosAttr.array;
        const currentSagX = currentFlow.x * 1.4;
        const currentSagZ = currentFlow.z * 1.4;

        for (let i = 0; i <= tetherSegments; i++) {
          const t = i / tetherSegments;
          const idx = i * 3;
          const sag = Math.sin(t * Math.PI) * 70.0;
          tetherArr[idx] = t * _mooringTop.x + sag * currentSagX;
          tetherArr[idx + 1] = anchorY + 1.5 + t * (_mooringTop.y - anchorY - 1.5);
          tetherArr[idx + 2] = t * _mooringTop.z + sag * currentSagZ;
        }
        tetherPosAttr.needsUpdate = true;
      }

      // ════════════════════════════════════════════════════════════════════════
      // 5. TELEMETRY STATUS LEDS
      // ════════════════════════════════════════════════════════════════════════
      // SYS_OK: Smooth breathing pulse
      const sysPulse = (Math.sin(time * 3.5) * 0.5 + 0.5);
      ledSysOkMat.color.setRGB(0.06 * sysPulse, 0.72 * sysPulse, 0.50 * sysPulse);

      // LORA_TX: Burst pulse when communicating or beaconing
      const loraPulse = isBursting ? (Math.sin(time * 18.0) > 0 ? 1.0 : 0.1) : (Math.sin(time * 1.5) > 0.85 ? 1.0 : 0.05);
      ledLoraTxMat.color.setRGB(0.96 * loraPulse, 0.62 * loraPulse, 0.04 * loraPulse);

      // CTD_RX: Blinking sensor bus activity
      const ctdPulse = Math.sin(time * 6.0) > 0.4 ? 1.0 : 0.08;
      ledCtdRxMat.color.setRGB(0.22 * ctdPulse, 0.74 * ctdPulse, 0.97 * ctdPulse);

      // ════════════════════════════════════════════════════════════════════════
      // 5B. PHASE 6B: THERMAL & POWER-BUDGET DYNAMIC VISUALS
      // ════════════════════════════════════════════════════════════════════════
      if (heaterState) {
        const isTripped = !!heaterState.isTripped;
        const isOverheat = !!heaterState.isOverheat;
        const isOverWattage = !!heaterState.isOverWattage;
        const temp = heaterState.temperature !== undefined ? heaterState.temperature : 3.8;
        const power = heaterState.powerWatts || 0.0;
        const isPowerOn = power > 0.05 && !isTripped;

        // 1. OVER-WATTAGE VISUALS:
        // Total load > source limit => battery supply wires pulse rapidly, power chip/MPPT blinks alert color
        if (isOverWattage) {
          const wirePulse = (Math.sin(time * 20.0) * 0.5 + 0.5);
          if (wireBatPos && wireBatPos.material) {
            wireBatPos.material.emissive = wireBatPos.material.emissive || new THREE.Color();
            wireBatPos.material.emissive.setRGB(1.0 * wirePulse, 0.18 * wirePulse, 0.02 * wirePulse);
            wireBatPos.material.emissiveIntensity = 2.2;
          }
          if (wireBatNeg && wireBatNeg.material) {
            wireBatNeg.material.emissive = wireBatNeg.material.emissive || new THREE.Color();
            wireBatNeg.material.emissive.setRGB(0.85 * wirePulse, 0.15 * wirePulse, 0.02 * wirePulse);
            wireBatNeg.material.emissiveIntensity = 1.6;
          }

          // MPPT Heat Sink & BMS board alert blink (6 Hz square wave)
          const alertBlink = (Math.sin(time * 12.0) > 0.0 ? 1.0 : 0.0);
          if (mpptHeatSink && mpptHeatSink.material) {
            mpptHeatSink.material.emissive = mpptHeatSink.material.emissive || new THREE.Color();
            mpptHeatSink.material.emissive.setRGB(0.95 * alertBlink, 0.25 * alertBlink, 0.05 * alertBlink);
            mpptHeatSink.material.emissiveIntensity = 1.4;
          }
          if (bmsBoard && bmsBoard.material) {
            bmsBoard.material.emissive = bmsBoard.material.emissive || new THREE.Color();
            bmsBoard.material.emissive.setRGB(0.90 * alertBlink, 0.15 * alertBlink, 0.05 * alertBlink);
            bmsBoard.material.emissiveIntensity = 1.2;
          }
        } else {
          // Normal wiring & power chip
          if (wireBatPos && wireBatPos.material && wireBatPos.material.emissive) wireBatPos.material.emissive.setRGB(0, 0, 0);
          if (wireBatNeg && wireBatNeg.material && wireBatNeg.material.emissive) wireBatNeg.material.emissive.setRGB(0, 0, 0);
          if (mpptHeatSink && mpptHeatSink.material && mpptHeatSink.material.emissive) mpptHeatSink.material.emissive.setRGB(0, 0, 0);
          if (bmsBoard && bmsBoard.material && bmsBoard.material.emissive) bmsBoard.material.emissive.setRGB(0, 0, 0);
        }

        // 2. OVERHEAT & HEATER PAD VISUALS:
        // Overheat => pad gradient orange to white-hot, heat shimmer above pad, faint thermal glow on neighbors
        // Protection trip => pad goes dark, chip says CUTOFF
        if (isTripped) {
          // PROTECTION TRIP: Pad goes dark, heat shimmer disappears, LED cutoff alert
          heatingPadMat.emissive = heatingPadMat.emissive || new THREE.Color();
          heatingPadMat.emissive.setRGB(0.0, 0.0, 0.0);
          heatingPadMat.emissiveIntensity = 0.0;
          heatShimmerMat.uniforms.uIntensity.value = 0.0;

          // LED indicates bimetallic cutoff (solid red warning)
          ledHeaterMat.color.setRGB(0.95, 0.05, 0.05);

          // Neighbors return to cold dark
          if (batteryTrayMat.emissive) batteryTrayMat.emissive.setRGB(0, 0, 0);
          if (cellMat.emissive) cellMat.emissive.setRGB(0, 0, 0);
        } else if (temp > 35.0 || isOverheat) {
          // OVERHEAT: Severe thermal state (>35°C up to +65°C)
          // Pad gradient: from fiery orange (0xf97316) to incandescent white-hot (0xffffff)
          const overheatNorm = Math.min(1.0, Math.max(0.0, (temp - 35.0) / 25.0));
          const r = 1.0;
          const g = 0.45 + 0.55 * overheatNorm; // 0.45 -> 1.0
          const b = 0.08 + 0.92 * overheatNorm; // 0.08 -> 1.0
          heatingPadMat.emissive = heatingPadMat.emissive || new THREE.Color();
          heatingPadMat.emissive.setRGB(r, g, b);
          heatingPadMat.emissiveIntensity = 1.4 + 2.1 * overheatNorm; // Up to 3.5 intensity (incandescent white-hot)

          // Heat shimmer active and undulating above the battery pad
          heatShimmerMat.uniforms.uIntensity.value = 0.4 + 0.6 * overheatNorm;
          heatShimmerMat.uniforms.uTime.value = time;

          // Faint thermal glow on neighboring battery enclosure, cells and heat pipe
          const neighborGlow = 0.25 + 0.55 * overheatNorm;
          batteryTrayMat.emissive = batteryTrayMat.emissive || new THREE.Color();
          batteryTrayMat.emissive.setRGB(0.55 * neighborGlow, 0.12 * neighborGlow, 0.02 * neighborGlow);
          batteryTrayMat.emissiveIntensity = 0.8;

          cellMat.emissive = cellMat.emissive || new THREE.Color();
          cellMat.emissive.setRGB(0.40 * neighborGlow, 0.08 * neighborGlow, 0.01 * neighborGlow);
          cellMat.emissiveIntensity = 0.6;

          // LED burns bright emergency red-amber
          ledHeaterMat.color.setRGB(1.0, 0.25, 0.02);
        } else if (isPowerOn) {
          // NORMAL HEATING: Pad emits warm amber glow (0xb45309)
          const heatBreath = 0.5 + 0.5 * (Math.sin(time * 3.0) * 0.5 + 0.5);
          heatingPadMat.emissive = heatingPadMat.emissive || new THREE.Color();
          heatingPadMat.emissive.setRGB(0.85 * heatBreath, 0.42 * heatBreath, 0.05 * heatBreath);
          heatingPadMat.emissiveIntensity = 0.5;

          // Heat shimmer zero at normal low temperature
          heatShimmerMat.uniforms.uIntensity.value = 0.0;
          heatShimmerMesh.visible = false;

          // Normal amber telemetry LED
          const heatPulse = 0.4 + 0.6 * (Math.sin(time * 2.5) * 0.5 + 0.5);
          ledHeaterMat.color.setRGB(0.96 * heatPulse, 0.58 * heatPulse, 0.08 * heatPulse);

          if (batteryTrayMat.emissive) batteryTrayMat.emissive.setRGB(0, 0, 0);
          if (cellMat.emissive) cellMat.emissive.setRGB(0, 0, 0);
        } else {
          // NORMAL IDLE: Heater off (within hysteresis comfort band 3.0°C - 5.0°C)
          heatingPadMat.emissive = heatingPadMat.emissive || new THREE.Color();
          heatingPadMat.emissive.setRGB(0.0, 0.0, 0.0);
          heatingPadMat.emissiveIntensity = 0.0;
          heatShimmerMat.uniforms.uIntensity.value = 0.0;
          heatShimmerMesh.visible = false;
          ledHeaterMat.color.setRGB(0.12, 0.08, 0.02); // Dim standby amber
          if (batteryTrayMat.emissive) batteryTrayMat.emissive.setRGB(0, 0, 0);
          if (cellMat.emissive) cellMat.emissive.setRGB(0, 0, 0);
        }
      } else {
        heatShimmerMesh.visible = false;
        // Fallback when heaterState is not supplied
        const heatPulse = 0.4 + 0.6 * (Math.sin(time * 2.5) * 0.5 + 0.5);
        ledHeaterMat.color.setRGB(0.96 * heatPulse, 0.58 * heatPulse, 0.08 * heatPulse);
      }
    }
  };
}
