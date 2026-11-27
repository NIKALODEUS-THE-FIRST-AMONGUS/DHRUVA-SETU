# Project DHRUVA SETU (SIH PS ID 26065 / MoES)

> **Autonomous Low-Cost Ocean Observation Platform for Polar and Southern Oceans**  
> Developed for Smart India Hackathon (Ministry of Earth Sciences, Govt. of India).  
> **YouTube Demonstration Video:** [https://youtu.be/iSF5zRWMjkU](https://youtu.be/iSF5zRWMjkU)

---

## 🌊 System Overview

**Project Dhruva Setu** is an autonomous, ultra-low-cost, self-righting polar oceanographic buoy engineered for extreme sub-zero conditions (-30°C to +40°C). It delivers high-frequency hydrographic vertical profiling, acoustic marine mammal tracking, and satellite/LoRa telemetry, while remaining under a total Bill of Materials (BOM) cost of **₹18,700 (~$225 USD)**.

---

## 🔬 3-Tier Cutaway Architecture & Subsystem Breakdown

| Subsystem | Core Components | Materials & Tech Specs | Cost (INR) |
| :--- | :--- | :--- | :--- |
| **Hull & Exterior Enclosure** | Conical HDPE/Delrin Shell, Slanted Solar Facets, Anti-Bird Spikes, Metacentric Ballast | UV-stabilized POM Delrin / HDPE shell, 16.1 kg cast MS keel counterweight, 316L stainless bird deterrent spikes, silicone foul-release coating | ₹2,800 |
| **Atmospheric Dome** | Polycarbonate Upper Mast Dome, Stevenson Radiation Shield | Dual 433MHz LoRa + Iridium SBD antennas, NEO-M9N GNSS, SHT45 humidity & TMP117 high-precision temperature sensors | ₹1,800 |
| **Tier 1: Compute Deck** | ESP32-S3 FreeRTOS Mainboard, TinyML Anomaly Engine | Conformal-coated FR4 PCB, ESP32-S3 Dual-Core LX7 @ 240MHz, TPL5110 nano-power gating (22 µA deep sleep), BNO085 9-DOF IMU, MicroSD logger | ₹3,500 |
| **Tier 2: Power Core** | Dual LiFePO4 Energy Bays, Kapton Thermal Envelope | Twin 12.8V 25Ah (300Wh total) LiFePO4 cells, gold Kapton thermal polyimide wrap, TP5100 MPPT solar charge controllers, 12V PTC pulse heating | ₹4,200 |
| **Tier 3: Actuation Deck** | Motorized Worm Gearbox & Profiling Winch | Cast aluminum self-locking 40:1 worm gearbox, NEMA 17 high-torque stepper, ABS tether spool, 6-channel continuous slip ring | ₹3,200 |
| **Sub-Sea CTD Payload** | Hydrodynamic Titanium/HDPE Deep-Water Sensor Pod | TI MSP430 low-power MCU, GY-MS5837 24-bit depth sensor (0.2cm resolution), DS18B20 needle temp, Inductive toroidal salinity cell, MAX485 bus | ₹3,200 |
| **Total Estimated BOM** | **Complete Commercial-Grade Autonomous Polar Buoy Platform** | **Sub-Zero Rated (-30°C to +40°C), 200m Profiling Depth, 18+ Months Endurance** | **~₹18,700** |

---

## 🛠️ Technology Stack

- **Framework**: React 18, Vite 5
- **3D engine**: Three.js (r165), used directly; GSAP for camera moves
- **Interface**: plain CSS (one stylesheet), Lucide icons, Chart.js
- **Sea and ice**: shaders written for this project (see "How the picture is made" below)

---

## 🚀 Running the Web Application

### Option 1: React + Vite Development Server (Recommended)
```bash
# 1. Install dependencies
npm install

# 2. Run local development server
npm run dev

# 3. Open browser at http://localhost:3000
```

### Option 2: Production Build
```bash
npm run build
npm run preview
```

### Option 3: Standalone Zero-Dependency Browser Preview
Simply open `index.html` directly in any modern WebGL-supported browser (Chrome, Edge, Firefox, Safari) with zero npm build step required.

---

## 🎮 Interactive Controls & Features

- **360° Orbit & Zoom**: Left-click drag to rotate camera, right-click drag to pan, scroll wheel to zoom.
- **Exploded View Slider**: Smoothly separate buoy components vertically from 0% to 100% to inspect internal tiers.
- **Interactive Component Raycasting**: Click any component (Hull, Solar, Dome, ESP32 Mainboard, Kapton Battery, Winch, CTD Probe) to open the real-time engineering specs and cost drawer.
- **Live 1 Hz Telemetry Stream**: Displays real-time System Voltage, SST Temperature, Salinity PSU, and TinyML health status.
- **View Modes**: Switch between `NORMAL`, `X-RAY VIEW`, and `POLAR BLIZZARD` modes.
- **CAD Architecture Blueprint**: Click `CAD BLUEPRINT` in the HUD to view comprehensive engineering schematics and subsystem breakdowns.

---

## 🎬 How the picture is made (branch `cinematic-overhaul`)

Everything in the scene is drawn at one scale, set by the hull: **128 mm to the unit**, so the Ø320 mm
ice belt has a radius of 1.25 units and one metre is 7.8125 units. Depth is not compressed: with 40 m
of line out the pod is 312 units below the buoy, and the camera follows it down.

| What | File | How |
| :--- | :--- | :--- |
| Scene of the visit | `src/components/3d/scenePresets.js` | Every visit draws one seed. From the seed and the season come the height and bearing of the sun, haze, cloud, sea state, ice cover and snow. `?seed=` and `?season=` in the address repeat a scene. There is no button to draw another: a scene comes with the visit, as weather does. |
| Sky | `src/components/3d/SkyVFX.js` | One dome: gradient, sun, cloud, stars, aurora. The same sky lights the hull and the ice by reflection and is what the sea mirrors. |
| Sea | `src/components/3d/OceanVFX.js` | One table of waves moves the mesh, lights it, and is sampled by the processor, so the hull and the ice sit on the water that is drawn. The mesh is a disc of rings that reaches the horizon. |
| Sea ice | `src/components/3d/SeaIceFloesVFX.js` | Brash, pancake ice and floes as instances. The graphics chip floats them on the same waves, carries them with the current, wraps the field round the camera and steers them round the hull. |
| Icebergs | `src/components/3d/GlacierIceVFX.js` | Blocks that have broken, tilted and frozen together; all welded into one mesh. |
| Buoy | `src/components/3d/DhruvaHullVFX.js` | Hull **DHRUVA-H2.3** from the sizes of its Fusion model: keel can Ø220, 25° cone, Ø320 ice belt, conical lid with twelve M4 screws, two solar panels, antenna cap, cradle tube, ring keel on four M8 rods. |
| Pod and tether | `src/components/3d/CTDSondeVFX.js` | The Ø60 × 220 mm pod that parks in the cradle tube, on a tether of 33 points. |
| Seals | `src/components/3d/BiologgerSealVFX.js` | Weddell seals at their true size (2.8 m), each one skin over a bending spine. |
| Snow, marine snow | `AtmosphereVFX.js`, `UnderwaterVFX.js` | Moved by the graphics chip; drawn as the streak a flake leaves while the shutter is open. |
| Finish | `src/components/3d/PostProcessingVFX.js` | One pass straight to the screen. Vignette and grain are CSS layers. If the machine cannot hold the pace, fewer pixels are drawn, not fewer frames. |

The electronics of view 4 and the texts of the information cards and of the slide show are those of
the original entry; they are shown on an inspection table, outside the hull.

### Checking a build

```bash
npm run build
node scripts/smoke.mjs          # walks through the simulator; fails if the page reports an error
node scripts/review.mjs after --query "seed=100010&season=summer" --views wide,buoy,top,keel,pod,seal
```

`scripts/review.mjs` photographs views and reports frames per second, the time the processor spends
on a frame and the time the graphics chip spends on it. Pictures go to `scripts/shots/` (not in Git).
