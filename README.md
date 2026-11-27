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

> <https://dhruva-setu.vercel.app> serves branch `main`, which is the rebuilt simulator described
> here. The simulator as it was entered is commit `edf9a35`.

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
- **On a phone or a tablet**: one finger turns the view, two come closer, a tap picks a part. Every
  button is large enough for a finger. On a phone held upright the seven views are behind one button
  of the bottom strip, and the card of a part, the settings and "About" come up from the bottom edge
  and can be pulled down again.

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
| A first pick without a pause | `src/components/3d/VFXScene.jsx` (`warmUp`) | A picked part turns the others to glass and opens the hull, which needs shaders the first frames never used. They are asked for as soon as the first frames are out and built beside the picture. In Chrome on the development machine the pause at the first pick went from about 0.8 s to between 0.1 and 0.2 s. |

### The interface

| What | File | How |
| :--- | :--- | :--- |
| Arrangement | `src/components/ui/useLayout.js` | One of four, from the size of the window and the kind of pointer: `desk` (a wide window and a mouse), `tablet`, `phone` (held upright) and `short` (a phone on its side). The root element carries it as `data-layout`, with `data-touch`; the stylesheet and the components read the same answer, so a rule and a component cannot disagree. |
| Strips | `TopBar.jsx`, `UnifiedControlDeck.jsx` | One strip at the top, one at the bottom. As the screen narrows they give way a step at a time, the least telling thing first; the stylesheet names, beside each step, the width the strip then needs. |
| Panels | `PartInspector.jsx`, `SettingsPanel.jsx`, `TeamDetailsModal.jsx`, `OnboardingTutorial.jsx`, `TourPresentationOverlay.jsx` | At the side of the picture where there is room. On a phone held upright they are sheets from the bottom edge. |
| Movement | `src/components/ui/motion.jsx` | Everything that appears, leaves or answers a press moves with one of a few springs, by Motion. Its heavy half (`motionFeatures.js`) is fetched on the side while the scene is built. A visitor who has asked the system for less movement gets less. |
| The lens in a narrow frame | `VFXScene.jsx` (`fitToFrame`) | The views are composed for a frame wider than it is high, of which the subject may fill four fifths from top to bottom. In a narrower one, and in a low one where the two strips take more than their fifth, the lens is widened, to 58° at most, and for the rest the camera steps back along its line of sight. While the card of a part is open, off the desk, the picture moves aside so that the part stands in the middle of what the card leaves. |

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
node scripts/devices.mjs
node scripts/review.mjs after --query "seed=100010&season=summer" --views wide,buoy,top,inside,keel,pod,seal,hull
node scripts/compare.mjs --ratio 1.25
node scripts/adapt-model.mjs
node scripts/first-use.mjs --compare --repeat 3 --actions pick,open
```

`scripts/smoke.mjs` walks through the simulator as a visitor would, then measures the two strips at
every width from a small phone to a wide desk. It fails if the page reports an error, if a step does
not do what it should, or if anything in the strips overlaps or runs off the edge.
`scripts/devices.mjs` opens the simulator as thirteen phones and tablets would, with touch, and takes
it through fifteen states on each: menus, a picked part, settings, guide, a cast, the open hull, the
slide show. It fails if a control is smaller than a finger needs or lies under something, if anything
hangs out of its strip or off the screen, if two panels lie on each other, or if words run into each
other. Then it walks each arrangement through every width it can have.
`scripts/review.mjs` photographs views and parts and reports frames per second, the time the processor
spends on a frame and the time the graphics chip spends on it. Pictures go to `scripts/shots/`
(not in Git).
`scripts/compare.mjs` times the frames of the built copy and of the published simulator in turns
within the same minute. A frame rate measured alone says little on a small machine: whatever else
uses the graphics chip at that moment moves it by a factor of two.
`scripts/adapt-model.mjs` runs the rule that decides how many pixels are drawn against models of
seven machines, without a browser, and fails if one of them ends at the wrong share.
`scripts/first-use.mjs` measures the pause the first time a part is picked or the hull is opened, in
a freshly started browser each time, with the warm-up of the scene and without it in turns.

## Built with

React 18 and Vite 5; Three.js r165, used directly; GSAP for the moves of the camera; Motion for the
moves of the interface; Lucide icons; one stylesheet. Type: Archivo and JetBrains Mono.

## Licence

MIT: see `LICENSE`.
