# Dhruva Setu: simulation of a polar ocean buoy

Smart India Hackathon 2026 · problem statement 26065 · Team Dhruva_1

A simulation, in the browser, of the buoy the team has designed: hull **DHRUVA-H2.3** with winch
**W1** and carrier board **DHRUVA-C1 Rev C**, afloat in a simulated Prydz Bay. It is a picture of a
design. No hardware has been built or tested.

| | |
| :--- | :--- |
| **Drawn from the design** | The printed parts of the hull and of the winch are the meshes of their own print files. The carrier board is the routed KiCad board: its faces are KiCad's pictures of it and its parts stand where the board file puts them. The figures on the cards are those of the team's project file. |
| **Simulated** | Weather, sea, ice, drift and seals, and every reading on the two strips. Each visit draws a new scene. None of it is a measurement. |
| **Not built** | Everything. What the team builds first is the simpler hull H3 with fixed probes and no moving parts; the winch and the pod shown here are an optional module, and the tag on a seal is an idea. |

The video of the entry, which shows the first concept: <https://youtu.be/iSF5zRWMjkU>

> Branch `main` is the simulator as it was entered, and it is what <https://dhruva-setu.vercel.app>
> serves. Branch `cinematic-overhaul` is the rebuilt simulator described here.

## Running it

```bash
npm install
npm run dev        # http://localhost:3000
```

```bash
npm run build      # the built copy goes to dist/
npm run preview
```

## Using it

- **Look around**: drag to turn the view, scroll to come closer.
- **Seven views**, on the bottom strip or with keys 1 to 7: wide, buoy, lid, electronics (on the
  bench: lid off, the carrier board lifted out), keel, pod, seals. `[` and `]` step through them.
- **Pick a part**: click any part of the buoy. One card says what it is for, how far it has come and
  what the project file gives for it. A part that is shut inside the hull opens the hull up. `Esc` closes.
- **Cast**: lowers the pod until its probes are 10 m down and brings it back. A real cast takes about
  three minutes each way; it is shown ten times faster. `L` keeps the camera on the pod.
- **Open hull**: lifts the lid, the hood of the winch and the deck with winch and electronics.
- **Season and place**, on the top strip. The weather of a scene decides the state of the buoy by the
  ice rule of the design: in very close ice the state is `ICE` and the pod stays in its tube, and
  there is no cast while it is colder than −2 °C inside the hull.
- **Slide show**: seven slides, two minutes and twenty seconds. **H** opens a short guide.

In the address: `?seed=100010` repeats a scene, `?season=summer|autumn|winter|spring`,
`?area=bharati`, `?view=wide|buoy|lid|electronics|keel|pod|seal`, `?inspect=carrier` opens on a part.

## How the picture is made

Everything is drawn at one scale, set by the hull: **128 mm to the unit**, so the Ø320 mm ice belt has
a radius of 1.25 units and one metre is 7.8125 units. Depth is not compressed.

| What | File | How |
| :--- | :--- | :--- |
| Printed parts | `src/components/3d/cad/` | Written by `scripts/import-cad.mjs` from the print packs of the hull and of the winch: welded meshes, 16 bits to a coordinate. `cadGeometry.js` turns them into geometry with smooth faces and sharp edges. |
| Hull, winch, keel | `src/components/3d/DhruvaHullVFX.js` | Hangs the printed parts where the model has them and adds what is bought or cut: screws, valve and vent, ring keel and rods, cells, gear motor, line on the drum. |
| Carrier board | `src/components/3d/CarrierBoardVFX.js` | The blade: printed tray, the board with KiCad's two pictures on its faces, every part of the front at its place (`cad/carrierRevC.js`), and the boards that plug into the sockets. The ESP32-S3 board and the NUCLEO-L432KC have the outlines their makers publish (Espressif's drawing of the DevKitC-1; figure 5 of ST's manual UM1956). |
| Buoy | `src/components/3d/AutonomousBuoyVFX.js` | Moves the hull on the water (heave near one second, roll near two) and opens it up. The buoy drifts: there is no mooring. |
| Pod and line | `src/components/3d/CTDSondeVFX.js` | The Ø60 × 220 mm pod on a 0.8 mm line of 33 points. While any of it is in the tube, the tube holds it on the axis of the hull. |
| Scene of the visit | `src/components/3d/scenePresets.js` | One seed gives sun, haze, cloud, sea state, ice cover, snow, air temperature and wind, each within what the season can show at 68° south, and from them the state of the buoy. |
| Sky | `src/components/3d/SkyVFX.js` | One dome: gradient, sun, cloud, stars, aurora. It also lights the hull and the ice, and is what the sea mirrors. |
| Sea | `src/components/3d/OceanVFX.js` | One table of waves moves the mesh, lights it, and is sampled by the processor, so the hull and the ice sit on the water that is drawn. |
| Sea ice, icebergs | `SeaIceFloesVFX.js`, `GlacierIceVFX.js` | Floes as instances floated by the graphics chip on the same waves; icebergs welded into one mesh. |
| Seals | `src/components/3d/BiologgerSealVFX.js` | Weddell seals at their true size (2.8 m), each one skin over a bending spine. |
| Finish | `src/components/3d/PostProcessingVFX.js` | One pass straight to the screen. If the machine cannot hold the pace, fewer pixels are drawn, not fewer frames: into a corner of the same drawing buffer, which the page enlarges, so that a change costs no pause. |

### Where the words come from

`src/constants/partsRegistry.js` (the cards) and `src/constants/slides.js` (the slide show) carry
every figure the visitor reads. They are taken from the project file of the team, which is not part of
this repository. A fact that changes there has to be changed here; nothing is to be written that the
project file does not support, and nothing is to be called built or measured before it is.

### Bringing the CAD in again

When the hull, the winch or the board changes:

```bash
node scripts/import-cad.mjs --h2 <DHRUVA-H2_print_pack> --w1 <DHRUVA-H3R_print_pack> --board <DHRUVA-C1_revC.kicad_pcb>
```

It reads the three sources and never changes them. The two pictures of the board
(`cad/carrier_top.png`, `cad/carrier_bottom.png`) are KiCad's own renders cut to the outline of the
board; they are replaced by hand.

### Checking a build

```bash
npm run build
node scripts/smoke.mjs
node scripts/review.mjs after --query "seed=100010&season=summer" --views wide,buoy,top,inside,keel,pod,seal,hull
node scripts/compare.mjs --ratio 1.25
node scripts/adapt-model.mjs
```

`scripts/smoke.mjs` walks through the simulator as a visitor would, then measures the two strips at
every width from a small phone to a wide desk. It fails if the page reports an error, if a step does
not do what it should, or if anything in the strips overlaps or runs off the edge.
`scripts/review.mjs` photographs views and parts and reports frames per second, the time the processor
spends on a frame and the time the graphics chip spends on it. Pictures go to `scripts/shots/`
(not in Git).
`scripts/compare.mjs` times the frames of the built copy and of the published simulator in turns
within the same minute. A frame rate measured alone says little on a small machine: whatever else
uses the graphics chip at that moment moves it by a factor of two.
`scripts/adapt-model.mjs` runs the rule that decides how many pixels are drawn against models of
seven machines, without a browser, and fails if one of them ends at the wrong share.

## Built with

React 18 and Vite 5; Three.js r165, used directly; GSAP for the moves of the camera; Lucide icons;
one stylesheet. Type: Archivo and JetBrains Mono.

## Licence

MIT: see `LICENSE`.
