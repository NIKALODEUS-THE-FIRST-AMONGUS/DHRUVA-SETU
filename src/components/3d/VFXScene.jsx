import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { createOceanSurface } from './OceanVFX';
import { UNITS_PER_METRE } from './sceneScale';
import { createSky } from './SkyVFX';
import { composeScene, describeScene, summariseScene } from './scenePresets';
import { createAtmosphere } from './AtmosphereVFX';
import { createPolarGlaciers } from './GlacierIceVFX';
import { createUnderwaterVFX } from './UnderwaterVFX';
import { createAutonomousBuoy } from './AutonomousBuoyVFX';
import { WATERLINE_RADIUS } from './DhruvaHullVFX';
import { createCTDSonde } from './CTDSondeVFX';
import { createBiologgerSeal } from './BiologgerSealVFX';
import { createSplashSystem } from './SplashVFX';
import { createSeaIceFloes } from './SeaIceFloesVFX';
import { createBharatiStation } from './BharatiStationVFX';
import { setupPostProcessing } from './PostProcessingVFX';
import { getPartById } from '../../constants/partsRegistry';
import PartInspector from '../ui/PartInspector';
import { currentModel } from '../../constants/currentModel';
import CurrentDriftHUD from '../ui/CurrentDriftHUD';
import { useLayout } from '../ui/useLayout';

/**
 * Where the lens stands for each view and what it looks at.
 *
 *   frame 'world'   fixed in the scene;
 *   frame 'buoy'    offsets from the buoy, which the lens keeps following;
 *   frame 'hull'    in the buoy's own frame (turns and leans with the hull), for close work;
 *   frame 'pod'     offsets from the profiling pod;
 *   frame 'seal'    offsets from the seal.
 *
 * One unit is 128 mm: the belt of the hull has a radius of 1.25 units.
 * The shore station and the ship are built in metres and stand 7.8125 times further out.
 */
const SHORE = UNITS_PER_METRE;
const VIEWS = {
  // `fit` says how far a view gives way to a narrow frame (see fitToFrame): a vista hardly at all.
  wide: { frame: 'world', fov: 46, camera: [4.0, 4.2, 17.5], target: [0, 0.7, 0], ease: 0.05, fit: 0.3 },
  buoy: { frame: 'buoy', fov: 38, camera: [3.4, 2.6, 6.2], target: [0, 0.2, 0], ease: 0.1 },
  lid: { frame: 'hull', fov: 38, camera: [1.7, 2.7, 3.4], target: [0, 0.85, 0], ease: 0.12 },
  // The hull opened up where it floats: lid, hood of the winch, and the deck with winch and blade.
  opened: { frame: 'hull', fov: 42, camera: [4.9, 4.6, 8.2], target: [0, 1.75, 0], ease: 0.12 },
  // The same on the bench, with the lens on the blade that hangs from the lifted deck.
  electronics: { frame: 'hull', fov: 34, camera: [3.3, 1.55, 1.7], target: [0.5, 1.0, 0.0], ease: 0.12 },
  keel: { frame: 'hull', fov: 42, camera: [3.0, -2.9, 5.4], target: [0, -3.6, 0], ease: 0.12 },
  ctd: { frame: 'pod', fov: 40, camera: [2.3, -0.5, 3.8], target: [0, 0.05, 0], ease: 0.14 },
  // Low beside the animal, so that the lens goes under the surface when the seal does.
  seal: { frame: 'seal', fov: 40, camera: [15, 2.4, 20], target: [0, 0.4, 1.5], ease: 0.08 },
  station: { frame: 'world', fov: 50, camera: [-46 * SHORE, 19 * SHORE, -58 * SHORE], target: [-76 * SHORE, 12 * SHORE, -88 * SHORE], ease: 0.08, fit: 0.3 },
  ship: { frame: 'world', fov: 48, camera: [52 * SHORE, 10 * SHORE, -48 * SHORE], target: [72 * SHORE, 4 * SHORE, -68 * SHORE], ease: 0.08, fit: 0.3 },
};
// Names that links and older code still use.
VIEWS.electronics_a = VIEWS.lid;
VIEWS.electronics_b = VIEWS.electronics;
VIEWS.electronics_c = VIEWS.keel;
VIEWS.exploded = VIEWS.electronics;

const isBenchView = (name) => name === 'electronics' || name === 'electronics_b' || name === 'exploded';

// The views and the poses of the parts are composed for a frame about one and a half times as wide
// as it is high, of which the subject may fill four fifths from top to bottom. In a narrower one, a
// phone held upright or a tablet with a card open beside the picture, the subject would be cut off
// at the sides; in a low one, a phone on its side, the two strips would cover its top and its foot.
// So the lens is widened, to 58° at most, and for the rest the camera steps back along its own line
// of sight.
const COMPOSED_ASPECT = 1.45;
const COMPOSED_SHARE = 0.8;
const WIDEST_LENS = 58;
const _fit = { fov: 40, step: 1 };
/**
 * @param fov       the lens the view was composed with, degrees
 * @param width     width of the frame that is free for the subject, pixels
 * @param height    height of the whole frame, pixels (the lens is measured over all of it)
 * @param freeHeight height that the strips, and a sheet if one is up, leave for the subject
 * @param strength  0 leaves the view alone, 1 keeps the whole composed width in sight
 */
function fitToFrame(fov, width, height, freeHeight, strength = 0.85) {
  const shrink = Math.max(1, Math.pow((COMPOSED_ASPECT * height) / Math.max(width, 1), strength), (COMPOSED_SHARE * height) / Math.max(freeHeight, 1));
  const half = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const widest = Math.tan(THREE.MathUtils.degToRad(Math.max(fov, WIDEST_LENS)) / 2);
  const lens = Math.min(half * shrink, widest);
  _fit.fov = THREE.MathUtils.radToDeg(2 * Math.atan(lens));
  _fit.step = (half * shrink) / lens;
  return _fit;
}

const STUDIO_COLOR = new THREE.Color(0x0a0f15);

// Scratch objects: nothing is allocated while the scene runs.
const _viewCamera = new THREE.Vector3();
const _viewTarget = new THREE.Vector3();
const _anchor = new THREE.Vector3();
const _selWorld = new THREE.Vector3();
const _connWorld = new THREE.Vector3();
const _mediumColor = new THREE.Color();
const _surface = { y: 0, slopeX: 0, slopeZ: 0, shiftX: 0, shiftZ: 0 };
const _currentFlow = { x: 0, z: 0 };
const _drawSize = new THREE.Vector2();
const _toHull = new THREE.Matrix4();

export default function VFXScene({
  currentDepth,
  cameraPreset,
  explodedView,
  vfxSettings,
  activeRegion,
  seaControls,
  onSealBreachUpdate,
  onSceneChange,
  onPartOpen,
  sceneInfo = null,
  isFollowingCTD,
  onDisengageCTD,
  season = 'summer',
  isTourRunning = false
}) {
  const { layout, touch } = useLayout();
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const touchRef = useRef(touch);
  touchRef.current = touch;
  const toneRef = useRef(vfxSettings?.toneMapping);
  const containerRef = useRef(null);
  const cutRef = useRef(null);
  const sceneElementsRef = useRef(null);
  const sealBreachRef = useRef({ isBreaching: false });
  const isTransitioningRef = useRef(false);
  const [selectedPartId, setSelectedPartId] = useState(null);
  const [hoveredPart, setHoveredPart] = useState(null);
  const [connectedPartPositions, setConnectedPartPositions] = useState([]);
  const [sceneLine, setSceneLine] = useState('');
  // Changes when the frame becomes a different kind of frame (a phone turned on its side, a window
  // made narrow): the view is then composed again for it.
  const [frameShape, setFrameShape] = useState(() => `${layout}:${Math.round((window.innerWidth / window.innerHeight) * 5)}`);
  const selectedPartIdRef = useRef(null);
  const hoveredMeshesRef = useRef([]);
  const savedCameraStateRef = useRef(null);
  const selectPartRef = useRef(null);
  const deselectPartRef = useRef(null);
  const onSceneChangeRef = useRef(onSceneChange);
  onSceneChangeRef.current = onSceneChange;
  const seasonRef = useRef(season);
  const telemetrySubscriberRef = useRef(null);
  const lastSealDataRef = useRef(null);
  const lastHoveredPartIdRef = useRef(null);
  const firstSeasonRef = useRef(true);

  // Build the scene once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // 1. Scene. The sky is a dome that is drawn first; the fog is the air between lens and subject.
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x9fb4c4, 0.001);

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 9000);
    camera.position.set(VIEWS.wide.camera[0], VIEWS.wide.camera[1], VIEWS.wide.camera[2]);

    // 3. Renderer: one pass, straight to the screen.
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false
    });
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.insertBefore(renderer.domElement, container.firstChild);
    window.__renderer = renderer;
    window.__debug = window.__debug || {};
    window.__debug.renderer = renderer;
    window.__debug.camera = camera;

    // 4. Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    // Far enough out to hold the shore station in frame (it stands some 120 m from the buoy).
    controls.maxDistance = 420;
    controls.minDistance = 0.3;
    controls.maxPolarAngle = Math.PI - 0.05;
    controls.target.set(VIEWS.wide.target[0], VIEWS.wide.target[1], VIEWS.wide.target[2]);

    // 5. Light: one sun (or moon), and the sky as fill. No shadow map: the hull is a rounded body,
    // so its dark side is dark without one, and the shade it throws on the water is drawn by the sea.
    const sunLight = new THREE.DirectionalLight(0xfff4e6, 3.0);
    scene.add(sunLight);
    scene.add(sunLight.target);

    const skyLight = new THREE.HemisphereLight(0xbcd3e6, 0x0b1c26, 0.35);
    scene.add(skyLight);

    const sky = createSky();
    scene.add(sky.mesh);

    // 6. The parts of the scene. Everything that can be clicked hangs under pickGroup.
    const pickGroup = new THREE.Group();
    pickGroup.name = 'pickGroup';
    scene.add(pickGroup);

    const sceneSeed = currentModel.getSeed();
    const initialPhysics = (activeRegion && activeRegion.seaPhysics) ? activeRegion.seaPhysics : {};
    const ocean = createOceanSurface(initialPhysics, sky.uniforms);
    scene.add(ocean.mesh);

    ocean.material.uniforms.u_buoyRadius.value = WATERLINE_RADIUS;

    const seaIceFloes = createSeaIceFloes(ocean, sceneSeed);
    scene.add(seaIceFloes.group);
    if (initialPhysics.iceFloeDensity !== undefined) {
      seaIceFloes.setDensity(initialPhysics.iceFloeDensity);
    }

    const atmosphere = createAtmosphere();
    scene.add(atmosphere.group);

    const glaciers = createPolarGlaciers(sceneSeed);
    scene.add(glaciers);
    if (initialPhysics.icebergDist) {
      glaciers.setDistanceScale(initialPhysics.icebergDist / 115);
    }

    const underwater = createUnderwaterVFX();
    scene.add(underwater.group);

    const buoy = createAutonomousBuoy();
    pickGroup.add(buoy.buoyRoot);

    const ctd = createCTDSonde();
    pickGroup.add(ctd.sondeGroup);
    scene.add(ctd.cableMesh);
    scene.add(ctd.trailGroup);

    const splash = createSplashSystem();
    scene.add(splash.group);

    const seal = createBiologgerSeal(splash, ocean);
    if (seal.podGroup) {
      pickGroup.add(seal.podGroup);
    } else {
      pickGroup.add(seal.sealRoot);
      scene.add(seal.signalBeam);
      scene.add(seal.hopSphere);
    }

    // The shore station, the ship and the boat are built in metres; the scene is not.
    const bharatiStation = createBharatiStation(ocean);
    const shoreGroup = new THREE.Group();
    shoreGroup.name = 'shore';
    shoreGroup.scale.setScalar(SHORE);
    shoreGroup.add(bharatiStation.group);
    scene.add(shoreGroup);
    bharatiStation.setTargetRegion(activeRegion ? activeRegion.id : 'prydz_bay_miz');

    // 7. Finish of the picture
    const postProcessing = setupPostProcessing(renderer, scene, camera, width, height);

    // The scene of the day: light, air, sea state, ice and snow, all drawn from one seed.
    const medium = { airColor: new THREE.Color(), airDensity: 0.001, waterColor: new THREE.Color(), waterDensity: 0.03 };
    const lightDirection = new THREE.Vector3(0.4, 0.3, -0.85).normalize();
    const waterBackdrop = new THREE.Color();
    let sunStrength = 3.0;
    let environment = null;

    function applyScene(sceneOfDay) {
      sky.apply(sceneOfDay);
      ocean.applyScene(sceneOfDay);
      seaIceFloes.applyScene(sceneOfDay);
      atmosphere.applyScene(sceneOfDay);

      lightDirection.copy(sceneOfDay.lightDirection);
      sunLight.color.copy(sceneOfDay.lightColor);
      sunStrength = sceneOfDay.lightIntensity * 3.0;
      sunLight.intensity = sunStrength;

      skyLight.color.copy(sceneOfDay.sky.zenith).lerp(sceneOfDay.sky.horizon, 0.5).multiplyScalar(sceneOfDay.sky.brightness);
      skyLight.groundColor.copy(sceneOfDay.sea.deep).multiplyScalar(2.0);
      skyLight.intensity = sceneOfDay.night ? 0.5 : 0.35;

      medium.airColor.copy(sceneOfDay.fog.color);
      medium.airDensity = sceneOfDay.fog.density;
      medium.waterColor.copy(sceneOfDay.water.color);
      medium.waterDensity = sceneOfDay.water.density;
      underwater.setLight(sceneOfDay.water.color, sceneOfDay.night ? 2.2 : 1.6);

      postProcessing.setExposure(sceneOfDay.exposure);
      environment = sky.buildEnvironment(renderer);
      scene.environment = environment;

      sceneElementsRef.current.sceneOfDay = sceneOfDay;
      setSceneLine(describeScene(sceneOfDay));
      if (onSceneChangeRef.current) onSceneChangeRef.current(summariseScene(sceneOfDay));
    }

    sceneElementsRef.current = {
      scene,
      camera,
      renderer,
      controls,
      postProcessing,
      sunLight,
      skyLight,
      sky,
      ocean,
      seaIceFloes,
      bharatiStation,
      glaciers,
      atmosphere,
      underwater,
      buoy,
      ctd,
      seal,
      splash,
      applyScene,
      sceneSeed,
      sceneOfDay: null,
      isFollowingCTD: false,
      cameraPreset: 'wide',
      explodedFactor: 0.0,
      benchFactor: 0.0,
      pickFactor: 0.0,
      targetDepth: currentDepth || 0.0,
      clock: new THREE.Clock(),
      // What the card of a part covers of the frame, in pixels (told by PartInspector), and how far
      // the picture is shifted so that the part stays in the middle of what is left.
      frame: { coverRight: 0, coverBottom: 0, shiftX: 0, shiftY: 0 }
    };

    // The heights of the two strips, as the stylesheet has them for the arrangement on the screen.
    // They are asked for once for each arrangement: the frame loop comes here sixty times a second.
    const strips = { of: '', top: 52, bottom: 56 };
    function stripHeights() {
      const arrangement = `${layoutRef.current}:${touchRef.current}`;
      if (strips.of !== arrangement) {
        const style = getComputedStyle(container);
        strips.of = arrangement;
        strips.top = parseFloat(style.getPropertyValue('--strip-height')) || 52;
        strips.bottom = parseFloat(style.getPropertyValue('--deck-height')) || 56;
      }
      return strips;
    }

    /**
     * The lens and the step back that a view composed with `fov` needs in the frame as it is now.
     * With a card open beside or below the picture, off the desk, the frame is what the card leaves:
     * its size is known from the arrangement before the card has been drawn (the same figures as in
     * the stylesheet: a sheet of 56 % of the height on a phone, a card of 380 px at the side).
     * The strips take their share of the height; a sheet comes up over the bottom one, not above it.
     */
    function fitFor(fov, strength, withCard = false) {
      const w = container.clientWidth;
      const h = container.clientHeight;
      const arrangement = layoutRef.current;
      let coverRight = 0;
      let coverBottom = 0;
      if (withCard && arrangement === 'phone') coverBottom = h * 0.56;
      else if (withCard && arrangement === 'short') coverRight = Math.min(360, w * 0.46) + 10;
      else if (withCard && arrangement === 'tablet') coverRight = Math.min(380, w - 32) + 16;
      const taken = stripHeights();
      return fitToFrame(fov, w - coverRight, h, h - taken.top - Math.max(taken.bottom, coverBottom), strength);
    }
    sceneElementsRef.current.fitFor = fitFor;

    applyScene(composeScene(sceneSeed, seasonRef.current));

    // If the graphics chip drops the page and takes it back (a driver reset, a sleeping laptop),
    // the light of the sky has to be made again; everything else three.js restores by itself.
    const onContextRestored = () => {
      if (sceneElementsRef.current.sceneOfDay) applyScene(sceneElementsRef.current.sceneOfDay);
      // Its shaders went with it: the ones a picked part needs are asked for again (see warmUp).
      warmAgain();
    };
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // A drag on the view releases the camera from the pod.
    controls.addEventListener('start', () => {
      if (sceneElementsRef.current.isFollowingCTD && onDisengageCTD) {
        onDisengageCTD();
      }
    });

    // The ray caster does not look at visibility: this does, up to the root.
    function isDrawn(object) {
      for (let node = object; node; node = node.parent) {
        if (!node.visible) return false;
      }
      return true;
    }

    /** The part a mesh belongs to: its own, or that of whatever carries it. */
    function partOf(object) {
      for (let node = object; node && node !== pickGroup; node = node.parent) {
        if (node.userData?.partId) return node.userData.partId;
      }
      return null;
    }

    // ── Helper: Find mesh matching partId in pickGroup ──
    function findMeshForPart(partId) {
      let found = null;
      pickGroup.traverse((child) => {
        if (!found && child.isMesh && partOf(child) === partId) {
          found = child;
        }
      });
      return found;
    }

    // ── Helper: Hover Rim/Emissive Boost & Restore ──
    function restoreHoverMaterials() {
      if (!hoveredMeshesRef.current || !hoveredMeshesRef.current.length) return;
      for (const m of hoveredMeshesRef.current) {
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => {
            if (mat.userData._origEmissive !== undefined && mat.emissive) {
              mat.emissive.setHex(mat.userData._origEmissive);
              mat.emissiveIntensity = mat.userData._origEmissiveInt;
              delete mat.userData._origEmissive;
              delete mat.userData._origEmissiveInt;
            }
          });
        }
      }
      hoveredMeshesRef.current = [];
    }

    function applyHoverBoost(partId) {
      restoreHoverMaterials();
      if (!partId) return;
      const matched = [];
      pickGroup.traverse((child) => {
        if (child.isMesh && partOf(child) === partId && child.material) {
          matched.push(child);
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat) => {
            if (mat.emissive) {
              if (mat.userData._origEmissive === undefined) {
                mat.userData._origEmissive = mat.emissive.getHex();
                mat.userData._origEmissiveInt = mat.emissiveIntensity || 0;
              }
              mat.emissive.setHex(0x9fd3e6);
              mat.emissiveIntensity = Math.max(0.32, (mat.userData._origEmissiveInt || 0) + 0.3);
            }
          });
        }
      });
      hoveredMeshesRef.current = matched;
    }

    // ── Helper: Dim other parts to ~15% & Restore ──
    function applyDimming(selectedId) {
      pickGroup.traverse((child) => {
        if (child.isMesh && child.material) {
          const isSelected = partOf(child) === selectedId;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat) => {
            if (!mat.userData._dimSaved) {
              mat.userData._dimSaved = true;
              mat.userData._origOpacity = mat.opacity !== undefined ? mat.opacity : 1.0;
              mat.userData._origTransparent = mat.transparent !== undefined ? mat.transparent : false;
            }
            const wasTransparent = mat.transparent;
            if (isSelected) {
              mat.opacity = mat.userData._origOpacity;
              mat.transparent = mat.userData._origTransparent;
            } else {
              mat.transparent = true;
              mat.opacity = 0.15;
            }
            // An opaque material ignores its opacity until its shader is rebuilt as a see-through one.
            if (mat.transparent !== wasTransparent) mat.needsUpdate = true;
          });
        }
      });
    }

    function restoreDimming() {
      pickGroup.traverse((child) => {
        if (child.isMesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat) => {
            if (mat.userData._dimSaved) {
              if (mat.transparent !== mat.userData._origTransparent) mat.needsUpdate = true;
              mat.opacity = mat.userData._origOpacity;
              mat.transparent = mat.userData._origTransparent;
              delete mat.userData._dimSaved;
              delete mat.userData._origOpacity;
              delete mat.userData._origTransparent;
            }
          });
        }
      });
    }

    // ── Shaders that the first frames do not use ──
    // A picked part turns every other part to glass and opens the hull. Glass needs another shader
    // than the solid part had, and what is shut inside the hull has never been drawn. Built at the
    // moment of the first pick, those shaders cost a pause of most of a second (0.75 s measured in
    // Chrome on the development machine, 27 Nov 2026), in which the card of the part does not come
    // up. So they are asked for as soon as the first frames are out: the browser builds them beside
    // the picture, and they are ready before a visitor has found a part to pick.
    const NO_PART = Symbol('no part');
    let warmedUp = false;
    function warmUp() {
      warmedUp = true;
      // A link that opens on a part has already asked for all of it. (`noWarmUp` is for the script
      // that measures what this saves.)
      if (selectedPartIdRef.current || window.__debug.noWarmUp) return;
      const started = performance.now();
      const before = renderer.info.programs.length;
      // As a picked part leaves the others: all of them see-through. `compile` goes through every
      // material of the scene, shown or not, and so reaches the inside of the hull as well.
      applyDimming(NO_PART);
      renderer.compile(scene, camera);
      restoreDimming();
      window.__debug.warmUp = { ms: Math.round(performance.now() - started), shaders: renderer.info.programs.length - before };
    }
    // Whatever makes every shader new (another tone of the colours, a graphics chip that was reset)
    // makes these new as well: they are asked for again a few frames later.
    const warmAgain = () => {
      warmedUp = false;
      framesAfterProbe = 0;
    };
    sceneElementsRef.current.warmAgain = warmAgain;

    // ── Picking a part, and the flight of the lens to it ──
    // While a part of the hull is picked the lens is carried in the frame of the hull: these are its
    // place and its subject in that frame.
    const pick = { active: false, flying: false, step: 1, cameraLocal: new THREE.Vector3(), targetLocal: new THREE.Vector3() };
    const selectPart = (partId) => {
      if (!partId) {
        deselectPart();
        return;
      }
      const part = getPartById(partId);
      if (!part) return;

      if (!selectedPartIdRef.current) {
        savedCameraStateRef.current = {
          pos: camera.position.clone(),
          target: controls.target.clone(),
          fov: camera.fov
        };
      }

      selectedPartIdRef.current = partId;
      setSelectedPartId(partId);
      restoreHoverMaterials();
      setHoveredPart(null);

      applyDimming(partId);
      // A part that is shut inside the hull is shown with the hull opened up.
      gsap.to(sceneElementsRef.current, { pickFactor: part.open ? 1.0 : 0.0, duration: 0.9, ease: 'power2.inOut' });

      const pose = part.cameraPose;
      gsap.killTweensOf(camera.position);
      gsap.killTweensOf(controls.target);
      gsap.killTweensOf(camera);
      gsap.killTweensOf(pick.cameraLocal);
      gsap.killTweensOf(pick.targetLocal);
      // The frame the card leaves decides the lens and how far back the camera stands.
      const fit = pose ? fitFor(pose.fov, 0.85, true) : null;
      pick.step = fit ? fit.step : 1;
      if (pose) {
        gsap.to(camera, {
          fov: fit.fov,
          duration: 0.9,
          ease: "power2.inOut",
          onUpdate: () => camera.updateProjectionMatrix()
        });
      }
      if (pose && pose.follow) {
        // The pod and the seals move: the frame loop carries the lens along with them.
        pick.active = false;
      } else if (pose) {
        // The hull rides the waves, so the lens rides with it: the pose is in the frame of the hull,
        // and the flight to it is flown in that frame.
        isTransitioningRef.current = true;
        buoy.buoyRoot.updateMatrixWorld(true);
        _toHull.copy(buoy.buoyRoot.matrixWorld).invert();
        pick.cameraLocal.copy(camera.position).applyMatrix4(_toHull);
        pick.targetLocal.copy(controls.target).applyMatrix4(_toHull);
        pick.active = true;
        pick.flying = true;
        gsap.to(pick.cameraLocal, {
          x: pose.target[0] + (pose.pos[0] - pose.target[0]) * pick.step,
          y: pose.target[1] + (pose.pos[1] - pose.target[1]) * pick.step,
          z: pose.target[2] + (pose.pos[2] - pose.target[2]) * pick.step,
          duration: 0.9,
          ease: "power2.inOut",
          onComplete: () => {
            pick.flying = false;
            isTransitioningRef.current = false;
          }
        });
        gsap.to(pick.targetLocal, {
          x: pose.target[0],
          y: pose.target[1],
          z: pose.target[2],
          duration: 0.9,
          ease: "power2.inOut"
        });
      }
    };

    const deselectPart = () => {
      gsap.to(sceneElementsRef.current, { pickFactor: 0.0, duration: 0.9, ease: 'power2.inOut' });
      gsap.killTweensOf(pick.cameraLocal);
      gsap.killTweensOf(pick.targetLocal);
      pick.active = false;
      pick.flying = false;
      restoreDimming();
      restoreHoverMaterials();
      setSelectedPartId(null);
      selectedPartIdRef.current = null;
      setConnectedPartPositions([]);

      if (savedCameraStateRef.current) {
        isTransitioningRef.current = true;
        const { pos, target, fov } = savedCameraStateRef.current;
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(controls.target);
        gsap.killTweensOf(camera);

        gsap.to(camera.position, {
          x: pos.x,
          y: pos.y,
          z: pos.z,
          duration: 0.9,
          ease: "power2.inOut",
          onComplete: () => {
            isTransitioningRef.current = false;
          }
        });

        gsap.to(controls.target, {
          x: target.x,
          y: target.y,
          z: target.z,
          duration: 0.9,
          ease: "power2.inOut"
        });

        gsap.to(camera, {
          fov: fov,
          duration: 0.9,
          ease: "power2.inOut",
          onUpdate: () => camera.updateProjectionMatrix()
        });
      }
    };

    selectPartRef.current = selectPart;
    deselectPartRef.current = deselectPart;

    // ── 3D PickGroup Raycasting & Interactive Inspection Listeners ──
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    // Fingers on the glass: a second one makes the gesture a pinch, and a pinch is never a tap.
    let pointersDown = 0;
    let wasGesture = false;
    // Where the mouse rests, looked at once a frame however often it reports.
    let hoverAt = null;
    let hoverQueued = false;

    const onPointerDown = (e) => {
      pointersDown += 1;
      if (pointersDown > 1) wasGesture = true;
      if (isTransitioningRef.current || e.target !== renderer.domElement) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e) => {
      // A finger does not hover, and a mouse that is turning the view is not pointing at anything.
      if (e.pointerType !== 'mouse' || e.buttons !== 0) return;
      hoverAt = { clientX: e.clientX, clientY: e.clientY };
      if (hoverQueued) return;
      hoverQueued = true;
      requestAnimationFrame(() => {
        hoverQueued = false;
        if (hoverAt) lookUnderPointer(hoverAt);
      });
    };

    const lookUnderPointer = (e) => {
      if (!renderer || !camera || isTransitioningRef.current) return;
      // The frame, not the canvas: on a slow machine the canvas is enlarged past the frame
      // (PostProcessingVFX.js).
      const rect = container.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObject(pickGroup, true);

      if (intersects.length > 0) {
        let hitInter = null;
        let hitPartId = null;
        for (const inter of intersects) {
          if (!isDrawn(inter.object)) continue;
          let cur = inter.object;
          while (cur && cur !== pickGroup && cur !== scene) {
            if (cur.userData?.partId) {
              hitInter = inter;
              hitPartId = cur.userData.partId;
              break;
            }
            cur = cur.parent;
          }
          if (hitPartId) break;
        }

        if (hitPartId && hitInter) {
          const part = getPartById(hitPartId);
          if (part) {
            renderer.domElement.style.cursor = 'pointer';
            applyHoverBoost(hitPartId);
            if (lastHoveredPartIdRef.current !== hitPartId) {
              lastHoveredPartIdRef.current = hitPartId;
              const screenPos = hitInter.point.clone().project(camera);
              const sx = (screenPos.x * 0.5 + 0.5) * rect.width;
              const sy = (-screenPos.y * 0.5 + 0.5) * rect.height;
              setHoveredPart({
                id: hitPartId,
                name: part.name,
                group: part.group,
                screenX: sx,
                screenY: sy
              });
            }
            return;
          }
        }
      }

      renderer.domElement.style.cursor = 'default';
      restoreHoverMaterials();
      if (lastHoveredPartIdRef.current !== null) {
        lastHoveredPartIdRef.current = null;
        setHoveredPart(null);
      }
    };

    const onPointerEnd = () => {
      pointersDown = Math.max(0, pointersDown - 1);
    };

    const onPointerUp = (e) => {
      const gesture = wasGesture;
      pointersDown = Math.max(0, pointersDown - 1);
      if (pointersDown === 0) wasGesture = false;
      if (gesture) return;
      if (isTransitioningRef.current || e.target !== renderer.domElement) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      // The view was being turned. A finger wanders a little more than a mouse while it taps.
      if (dist > (e.pointerType === 'mouse' ? 8 : 12)) return;

      // The frame, not the canvas: on a slow machine the canvas is enlarged past the frame
      // (PostProcessingVFX.js).
      const rect = container.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObject(pickGroup, true);

      if (intersects.length > 0) {
        for (const inter of intersects) {
          if (!isDrawn(inter.object)) continue;
          let cur = inter.object;
          let hitPartId = null;
          while (cur && cur !== pickGroup && cur !== scene) {
            if (cur.userData?.partId) {
              hitPartId = cur.userData.partId;
              break;
            }
            cur = cur.parent;
          }
          if (hitPartId) {
            selectPart(hitPartId);
            break;
          }
        }
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        deselectPart();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('keydown', onKeyDown);

    // 8. The loop, and the hooks the test scripts use
    let animationFrameId;
    let lastTime = 0;
    let isTimeFrozen = false;
    let frozenTimestamp = 10.0;
    let frameCount = 0;
    let frameTimeSum = 0;
    let probeComplete = false;
    let framesAfterProbe = 0;
    let tick = 0;
    let wasBelow = null;
    let wasStudio = null;
    let loopMs = 0;

    window.__debug = window.__debug || {};
    window.__debug.selectPart = (id) => {
      if (selectPartRef.current) {
        selectPartRef.current(id);
        return true;
      }
      return false;
    };
    window.__debug.hoverPart = (id) => {
      const p = getPartById(id);
      if (p) {
        const mesh = findMeshForPart(id);
        if (mesh && container) {
          const wp = new THREE.Vector3();
          mesh.getWorldPosition(wp);
          const proj = wp.clone().project(camera);
          const w = container.clientWidth;
          const h = container.clientHeight;
          applyHoverBoost(id);
          setHoveredPart({
            id,
            name: p.name,
            group: p.group,
            screenX: (proj.x * 0.5 + 0.5) * w,
            screenY: (-proj.y * 0.5 + 0.5) * h
          });
          return true;
        }
      }
      return false;
    };
    window.__debug.deselectPart = () => {
      if (deselectPartRef.current) {
        deselectPartRef.current();
      }
    };
    window.__debug.getSelectedPart = () => selectedPartIdRef.current;

    let simTimeOffset = 0;
    window.__debug.setWinchDepth = (m) => {
      sceneElementsRef.current.targetDepth = Number(m);
    };

    window.__debug.stepTime = (seconds) => {
      simTimeOffset += Number(seconds);
      const curTime = (isTimeFrozen ? frozenTimestamp : sceneElementsRef.current.clock.getElapsedTime()) + simTimeOffset;
      if (window.__stepSimFrame) {
        window.__stepSimFrame(curTime, 0.016);
      }
    };

    window.__debug.setSeed = (n) => {
      currentModel.setSeed(n);
      sceneElementsRef.current.sceneSeed = Number(n);
      applyScene(composeScene(Number(n), seasonRef.current));
      const curTime = (isTimeFrozen ? frozenTimestamp : sceneElementsRef.current.clock.getElapsedTime()) + simTimeOffset;
      return currentModel.get(curTime);
    };

    window.__debug.getScene = () => {
      const sceneOfDay = sceneElementsRef.current.sceneOfDay;
      return sceneOfDay ? { seed: sceneOfDay.seed, season: sceneOfDay.season, look: sceneOfDay.lookId, line: describeScene(sceneOfDay) } : null;
    };

    window.__debug.getSeed = () => currentModel.getSeed();

    window.__debug.getCurrent = () => {
      const curTime = (isTimeFrozen ? frozenTimestamp : sceneElementsRef.current.clock.getElapsedTime()) + simTimeOffset;
      return currentModel.get(curTime);
    };

    window.__debug.setSeason = (s) => {
      const curTime = (isTimeFrozen ? frozenTimestamp : sceneElementsRef.current.clock.getElapsedTime()) + simTimeOffset;
      currentModel.setSeason(s, curTime);
    };

    window.__debug.getPositions = () => {
      const bPos = buoy.buoyRoot.position;
      const sPos = ctd.sondeGroup.position;
      const wExit = buoy.getWinchExitWorldPosition ? buoy.getWinchExitWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
      const cableArr = ctd.cableMesh.geometry.attributes.position.array;
      const topCable = new THREE.Vector3(cableArr[0], cableArr[1], cableArr[2]);
      const bottomIdx = (cableArr.length / 3 - 1) * 3;
      const bottomCable = new THREE.Vector3(cableArr[bottomIdx], cableArr[bottomIdx + 1], cableArr[bottomIdx + 2]);
      
      const topDist = topCable.distanceTo(wExit);
      const eyeletPos = new THREE.Vector3(0, 116 / 128, 0).applyMatrix4(ctd.sondeGroup.matrixWorld);
      const bottomDist = bottomCable.distanceTo(eyeletPos);
      const tetherConnected = topDist < 0.05 && bottomDist < 0.05;

      return {
        buoy: { x: Number(bPos.x.toFixed(4)), y: Number(bPos.y.toFixed(4)), z: Number(bPos.z.toFixed(4)) },
        sonde: { x: Number(sPos.x.toFixed(4)), y: Number(sPos.y.toFixed(4)), z: Number(sPos.z.toFixed(4)) },
        winchExit: { x: Number(wExit.x.toFixed(4)), y: Number(wExit.y.toFixed(4)), z: Number(wExit.z.toFixed(4)) },
        tetherConnected,
        topDist: Number(topDist.toFixed(4)),
        bottomDist: Number(bottomDist.toFixed(4)),
        depth: sceneElementsRef.current.targetDepth || 0
      };
    };

    window.__debug.renderer = renderer;
    window.__debug.scene = scene;
    window.__debug.postProcessing = postProcessing;

    window.__debugVFX = {
      freezeTime: (freeze = true, fixedT = 10.0) => {
        isTimeFrozen = freeze;
        frozenTimestamp = fixedT;
      }
    };

    /** Where a view wants the lens and its subject, in the world, this frame. */
    function resolveView(name, outCamera, outTarget) {
      const view = VIEWS[name] || VIEWS.wide;
      outCamera.set(view.camera[0], view.camera[1], view.camera[2]);
      outTarget.set(view.target[0], view.target[1], view.target[2]);
      if (view.frame === 'buoy') {
        outCamera.add(buoy.buoyRoot.position);
        outTarget.add(buoy.buoyRoot.position);
      } else if (view.frame === 'hull') {
        buoy.buoyRoot.updateMatrixWorld(true);
        outCamera.applyMatrix4(buoy.buoyRoot.matrixWorld);
        outTarget.applyMatrix4(buoy.buoyRoot.matrixWorld);
      } else if (view.frame === 'pod') {
        ctd.sondeGroup.getWorldPosition(_anchor);
        outCamera.add(_anchor);
        outTarget.add(_anchor);
      } else if (view.frame === 'seal') {
        outCamera.add(seal.sealRoot.position);
        outTarget.add(seal.sealRoot.position);
      }
      // In a narrow frame the camera stands further back on the same line; `_fit.fov` is its lens.
      const fit = fitFor(view.fov, view.fit ?? 0.85);
      if (fit.step > 1.001) outCamera.sub(outTarget).multiplyScalar(fit.step).add(outTarget);
      return view;
    }
    sceneElementsRef.current.resolveView = resolveView;

    const partMeshes = new Map();
    function meshOfPart(partId) {
      if (!partMeshes.has(partId)) partMeshes.set(partId, findMeshForPart(partId));
      return partMeshes.get(partId);
    }
    /** Where the lines of a part end, in the world: the place its entry names, or the middle of its mesh. */
    function anchorOfPart(part, target) {
      if (part.anchor) {
        target.set(part.anchor[0], part.anchor[1], part.anchor[2]).applyMatrix4(buoy.frameOf(part.id).matrixWorld);
        return true;
      }
      const mesh = meshOfPart(part.id);
      if (!mesh) return false;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      target.copy(mesh.geometry.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      return true;
    }

    const stepSimulationFrame = (t, dt) => {
      const buoyX = buoy.buoyRoot.position.x;
      const buoyZ = buoy.buoyRoot.position.z;

      // The water under the hull: its height and its slope, from the same waves that are drawn.
      const surface = ocean.sample(buoyX, buoyZ, _surface);
      const waveElev = surface.y;
      const pitch = -surface.slopeZ * 0.6;
      const roll = surface.slopeX * 0.6;
      const waveSurgeX = surface.shiftX;
      const waveSurgeZ = surface.shiftZ;

      // One current drives the hull, the pod, the ice and the snow.
      const currentData = currentModel.get(t);
      _currentFlow.x = currentData.x;
      _currentFlow.z = currentData.z;

      ocean.material.uniforms.u_buoyPos.value.set(buoyX, buoyZ);
      ocean.follow(controls.target.x, controls.target.z);
      ocean.update(t, dt);
      sky.update(t);
      seaIceFloes.update(t, currentData, controls.target);
      bharatiStation.update(t);
      atmosphere.setWind(currentData.wind.x, currentData.wind.z);
      atmosphere.update(t, renderer);
      underwater.update(t, dt, buoy.buoyRoot.position, currentData, renderer, wasBelow === true);
      splash.update(dt, currentData.wind);

      // The readout is text: four times a second is as fast as anyone reads.
      if (tick % 15 === 0 && telemetrySubscriberRef.current) {
        telemetrySubscriberRef.current({
          headingDeg: currentData.headingDeg,
          speedMps: currentData.speedMps,
          speedCmpSec: currentData.speedCmpSec,
          seed: currentData.seed,
          seasonName: currentData.seasonName
        });
      }

      const state = sceneElementsRef.current;
      const targetDepth = state.targetDepth || 0;
      buoy.update({
        time: t,
        delta: dt,
        waveElevation: waveElev,
        surgeX: waveSurgeX,
        surgeZ: waveSurgeZ,
        pitch,
        roll,
        exploded: Math.max(state.explodedFactor || 0, state.benchFactor || 0, state.pickFactor || 0),
        onBench: isBenchView(state.cameraPreset),
        lineOut: targetDepth,
      });

      ctd.update(t, targetDepth, buoy, _currentFlow, dt);

      const sealData = seal.update(t, buoy.buoyRoot.position);
      sealBreachRef.current = sealData;
      if (onSealBreachUpdate) {
        const last = lastSealDataRef.current;
        const now = performance.now();
        if (
          !last ||
          last.isBreaching !== sealData.isBreaching ||
          Math.abs(last.sealDepth - sealData.sealDepth) >= 2.0 ||
          now - last.time >= 500
        ) {
          lastSealDataRef.current = {
            isBreaching: sealData.isBreaching,
            sealDepth: sealData.sealDepth,
            time: now
          };
          onSealBreachUpdate(sealData);
        }
      }
    };
    window.__stepSimFrame = stepSimulationFrame;

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const loopStart = performance.now();
      const elements = sceneElementsRef.current;
      const rawTime = elements.clock.getElapsedTime();
      const time = isTimeFrozen ? frozenTimestamp : rawTime;
      const delta = isTimeFrozen ? 0.0 : Math.min(0.1, rawTime - lastTime);
      const frameSeconds = rawTime - lastTime;
      lastTime = rawTime;
      tick++;

      // First frames: how fast is this machine? (read by the settings panel and the test scripts)
      if (!probeComplete && delta > 0) {
        frameCount++;
        frameTimeSum += delta;
        if (frameCount >= 30) {
          probeComplete = true;
          const avgMs = (frameTimeSum / 30) * 1000;
          let tier = 'high';
          if (avgMs > 28) tier = 'low';
          else if (avgMs > 18) tier = 'medium';
          window.__debug.detectedTier = tier;
          window.__debug.avgFrameTimeMs = avgMs.toFixed(1);
        }
      }
      // A few frames after the machine has been timed: the shaders a picked part will ask for (see warmUp).
      if (!warmedUp && probeComplete && ++framesAfterProbe > 10) warmUp();
      // Later: if the machine cannot hold the pace, draw fewer pixels rather than fewer frames.
      if (rawTime > 4 && !isTimeFrozen) {
        postProcessing.adapt(frameSeconds * 1000);
      }

      stepSimulationFrame(time, delta);

      const preset = elements.cameraPreset;
      const isPartB = isBenchView(preset);

      // ── What the lens is in: air, water, or the studio of the electronics view ──
      const below = camera.position.y < ocean.getWaveHeight(camera.position.x, camera.position.z) - 0.03;
      if (isPartB) {
        if (wasStudio !== true) {
          sky.mesh.visible = false;
          scene.background = STUDIO_COLOR;
          scene.fog.color.copy(STUDIO_COLOR);
          scene.fog.density = 0.0;
          sunLight.intensity = Math.max(2.2, sunStrength);
        }
      } else if (below !== wasBelow || wasStudio !== false) {
        if (below) {
          sky.mesh.visible = false;
          scene.background = waterBackdrop;
          sunLight.intensity = sunStrength * 0.45;
        } else {
          sky.mesh.visible = true;
          scene.background = null;
          scene.fog.color.copy(medium.airColor);
          scene.fog.density = medium.airDensity;
          sunLight.intensity = sunStrength;
          ocean.setMedium(medium.airColor, medium.airDensity, 0);
        }
      }
      if (!isPartB && below) {
        // Deeper water is darker and closes in sooner.
        const depth = Math.min(1.0, Math.abs(camera.position.y) / (150.0 * UNITS_PER_METRE));
        _mediumColor.copy(medium.waterColor).multiplyScalar(1.0 - 0.8 * depth);
        scene.fog.color.copy(_mediumColor);
        scene.fog.density = medium.waterDensity * (1.0 + 0.5 * depth);
        waterBackdrop.copy(_mediumColor);
        ocean.setMedium(_mediumColor, scene.fog.density, 1);
      }
      wasBelow = below;
      wasStudio = isPartB;

      // The sun stands in the same direction from wherever the hull is.
      sunLight.target.position.copy(buoy.buoyRoot.position);
      sunLight.position.copy(buoy.buoyRoot.position).addScaledVector(lightDirection, 60);
      sunLight.target.updateMatrixWorld();

      // ── Lines from the selected part to the parts it goes with ──
      if (selectedPartIdRef.current && (isTransitioningRef.current || tick % 3 === 0)) {
        const selPart = getPartById(selectedPartIdRef.current);
        if (selPart && anchorOfPart(selPart, _selWorld)) {
          _selWorld.project(camera);
          const w = container.clientWidth;
          const h = container.clientHeight;
          const targetX = (_selWorld.x * 0.5 + 0.5) * w;
          const targetY = (-_selWorld.y * 0.5 + 0.5) * h;
          const nodes = [];
          for (const connId of (selPart.connectsTo || [])) {
            const connPart = getPartById(connId);
            if (connPart && anchorOfPart(connPart, _connWorld)) {
              _connWorld.project(camera);
              if (_connWorld.z < 1.0) {
                nodes.push({
                  id: connId,
                  name: connPart.name,
                  x: (_connWorld.x * 0.5 + 0.5) * w,
                  y: (-_connWorld.y * 0.5 + 0.5) * h,
                  targetX,
                  targetY
                });
              }
            }
          }
          setConnectedPartPositions(nodes);
        }
      }

      // ── The lens keeps its subject ──
      const selectedPose = selectedPartIdRef.current ? getPartById(selectedPartIdRef.current)?.cameraPose : null;
      if (selectedPose && selectedPose.follow) {
        // A part of the pod or on a seal: the pose rides with what carries it.
        if (selectedPose.follow === 'seal') _anchor.copy(seal.sealRoot.position);
        else ctd.sondeGroup.getWorldPosition(_anchor);
        _viewCamera.set(selectedPose.pos[0], selectedPose.pos[1], selectedPose.pos[2]).add(_anchor);
        _viewTarget.set(selectedPose.target[0], selectedPose.target[1], selectedPose.target[2]).add(_anchor);
        if (pick.step > 1.001) _viewCamera.sub(_viewTarget).multiplyScalar(pick.step).add(_viewTarget);
        camera.position.lerp(_viewCamera, 0.08);
        controls.target.lerp(_viewTarget, 0.12);
      } else if (pick.active) {
        // A part of the hull: the lens keeps its place in the frame of the hull as the hull moves.
        camera.position.copy(pick.cameraLocal).applyMatrix4(buoy.buoyRoot.matrixWorld);
        controls.target.copy(pick.targetLocal).applyMatrix4(buoy.buoyRoot.matrixWorld);
      } else if (!isTransitioningRef.current && !selectedPartIdRef.current) {
        const followsPod = elements.isFollowingCTD || preset === 'ctd';
        const view = resolveView(followsPod ? 'ctd' : preset, _viewCamera, _viewTarget);
        controls.target.lerp(_viewTarget, view.ease);
        // Views of something that moves carry the camera along; the others leave it to the visitor.
        if (followsPod) {
          camera.position.lerp(_viewCamera, 0.3);
          controls.target.lerp(_viewTarget, 0.3);
        } else if (view.frame === 'buoy' || view.frame === 'seal') {
          camera.position.lerp(_viewCamera, view.ease * 0.85);
        }
      }

      // On the bench there is no sea: only the buoy, standing on its ring keel.
      const outside = !isPartB;
      ocean.mesh.visible = outside;
      splash.group.visible = outside;
      seaIceFloes.group.visible = outside;
      glaciers.visible = outside;
      atmosphere.group.visible = outside && !below;
      underwater.group.visible = outside;
      ctd.sondeGroup.visible = outside;
      ctd.cableMesh.visible = outside;
      ctd.trailGroup.visible = outside;
      seal.podGroup.visible = outside;
      shoreGroup.visible = outside;
      // Deck, winch, batteries and blade are shut inside the hull: they are drawn when the hull is
      // opened up, on the bench, or when a part is picked and the rest turns to glass.
      const hullOpen = isPartB || elements.explodedFactor > 0.01 || elements.benchFactor > 0.01 || elements.pickFactor > 0.01 || !!selectedPartIdRef.current;
      buoy.setInsideVisible(hullOpen);
      // Closed, the hull hides a generous hole in the sea; open, the water has to stop inside the
      // thickness of its wall, which is 4.4 mm of the 153 mm radius there.
      ocean.material.uniforms.u_hullHole.value = hullOpen ? 0.985 : 0.8;

      controls.update();
      if (pick.active && !pick.flying) {
        // Whatever the visitor has turned or zoomed is kept, again in the frame of the hull.
        _toHull.copy(buoy.buoyRoot.matrixWorld).invert();
        pick.cameraLocal.copy(camera.position).applyMatrix4(_toHull);
        pick.targetLocal.copy(controls.target).applyMatrix4(_toHull);
      }

      // Close work needs a near plane a few millimetres out; a wide shot gets a deeper one,
      // which keeps the far ice steady against the sea.
      const reach = camera.position.distanceTo(controls.target);
      const near = THREE.MathUtils.clamp(reach * 0.02, 0.05, 1.2);
      if (Math.abs(near - camera.near) > camera.near * 0.08) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }

      // The picture is shifted so that a picked part stays in the middle of what its card leaves.
      const frame = elements.frame;
      if (Math.abs(frame.shiftX) > 0.5 || Math.abs(frame.shiftY) > 0.5) {
        camera.setViewOffset(container.clientWidth, container.clientHeight, frame.shiftX, frame.shiftY, container.clientWidth, container.clientHeight);
      } else if (camera.view && camera.view.enabled) {
        camera.clearViewOffset();
      }

      postProcessing.update(time, camera.position.y, preset);
      postProcessing.composer.render();

      // Time this frame took on the processor (the graphics chip works on after this returns).
      loopMs += (performance.now() - loopStart - loopMs) * 0.05;
      window.__debug.loopMs = loopMs;
    };

    animate();

    // 9. Resize
    const handleResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      postProcessing.setSize(w, h);
      setFrameShape(`${layoutRef.current}:${Math.round((w / h) * 5)}`);
    };
    window.addEventListener('resize', handleResize);

    // Links that open on a part (?inspect=partId or ?hover=partId)
    const urlParams = new URLSearchParams(window.location.search);
    const inspectParam = urlParams.get('inspect');
    const hoverParam = urlParams.get('hover');
    if (inspectParam) {
      setTimeout(() => {
        if (selectPartRef.current) selectPartRef.current(inspectParam);
      }, 800);
    } else if (hoverParam) {
      setTimeout(() => {
        if (window.__debug && window.__debug.hoverPart) window.__debug.hoverPart(hoverParam);
      }, 800);
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerEnd);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      postProcessing.dispose();
      sky.dispose();
      ocean.dispose();
      seaIceFloes.dispose();
      atmosphere.dispose();
      if (glaciers.dispose) glaciers.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Depth the pod is sent to
  useEffect(() => {
    if (sceneElementsRef.current) {
      sceneElementsRef.current.targetDepth = currentDepth;
    }
  }, [currentDepth]);

  // Opened-up view
  useEffect(() => {
    if (sceneElementsRef.current) {
      gsap.to(sceneElementsRef.current, {
        explodedFactor: explodedView ? 1.0 : 0.0,
        duration: 1.4,
        ease: 'power3.inOut'
      });
    }
  }, [explodedView]);

  // Picture settings
  useEffect(() => {
    const elements = sceneElementsRef.current;
    if (!elements || !elements.postProcessing) return;
    const pp = elements.postProcessing;
    if (vfxSettings.quality) {
      pp.setQualityTier(vfxSettings.quality);
    }
    if (vfxSettings.toneMapping) {
      pp.setToneMapping(vfxSettings.toneMapping);
      // Another tone means other shaders for everything, also for what a picked part will need.
      if (toneRef.current !== vfxSettings.toneMapping && elements.warmAgain) elements.warmAgain();
      toneRef.current = vfxSettings.toneMapping;
    }
    if (vfxSettings.vignette !== undefined) {
      pp.setVignetteGrainEnabled(vfxSettings.vignette);
    }
  }, [vfxSettings]);

  // Region
  useEffect(() => {
    const elements = sceneElementsRef.current;
    if (!elements || !activeRegion) return;
    const { ocean, seaIceFloes, bharatiStation, glaciers } = elements;
    if (activeRegion.seaPhysics) {
      ocean.setRegionPhysics(activeRegion.seaPhysics);
      seaIceFloes.setDensity(activeRegion.seaPhysics.iceFloeDensity);
      glaciers.setDistanceScale(activeRegion.seaPhysics.icebergDist / 115);
    }
    bharatiStation.setTargetRegion(activeRegion.id);
  }, [activeRegion]);

  // Sliders of the sea
  useEffect(() => {
    const elements = sceneElementsRef.current;
    if (!elements || !seaControls) return;
    const { ocean, seaIceFloes } = elements;
    if (seaControls.waveHeightScale !== undefined) {
      ocean.setWaveHeightScale(seaControls.waveHeightScale);
    }
    if (seaControls.foamIntensity !== undefined) {
      ocean.setFoamIntensity(seaControls.foamIntensity);
    }
    if (seaControls.iceFloeDensity !== undefined) {
      seaIceFloes.setDensity(seaControls.iceFloeDensity);
    }
  }, [seaControls]);

  // Season: a new scene of the same seed, cut to as a film cuts.
  useEffect(() => {
    const elements = sceneElementsRef.current;
    if (!elements) return;
    seasonRef.current = season;
    const curTime = elements.clock ? elements.clock.getElapsedTime() : 0;
    currentModel.setSeason(season, curTime);
    if (elements.atmosphere.setSeason) {
      elements.atmosphere.setSeason(season);
    }
    if (firstSeasonRef.current) {
      // The scene of the first season was composed when the scene was built.
      firstSeasonRef.current = false;
      return;
    }
    const cut = cutRef.current;
    if (cut) cut.classList.add('is-cutting');
    const timer = setTimeout(() => {
      elements.applyScene(composeScene(elements.sceneSeed, season));
      if (cut) cut.classList.remove('is-cutting');
    }, 190);
    return () => {
      clearTimeout(timer);
      if (cut) cut.classList.remove('is-cutting');
    };
  }, [season]);

  // Move the lens to a view
  useEffect(() => {
    const elements = sceneElementsRef.current;
    if (!elements) return;
    elements.cameraPreset = cameraPreset;
    // On the bench the hull is shown opened up; away from it, as the Open hull button says.
    gsap.to(elements, { benchFactor: isBenchView(cameraPreset) ? 1.0 : 0.0, duration: 1.2, ease: 'power3.inOut' });
    const { camera, controls, bharatiStation } = elements;
    if (bharatiStation?.setCameraPreset) {
      bharatiStation.setCameraPreset(cameraPreset);
    }

    isTransitioningRef.current = true;
    elements.resolveView(cameraPreset, _viewCamera, _viewTarget);
    // The lens that goes with the view in this frame (resolveView has just worked it out).
    const lens = _fit.fov;

    gsap.to(camera, {
      fov: lens,
      duration: 1.5,
      ease: 'power3.inOut',
      onUpdate: () => camera.updateProjectionMatrix()
    });
    gsap.to(camera.position, {
      x: _viewCamera.x,
      y: _viewCamera.y,
      z: _viewCamera.z,
      duration: 1.5,
      ease: 'power3.inOut',
      onComplete: () => {
        isTransitioningRef.current = false;
      }
    });
    gsap.to(controls.target, {
      x: _viewTarget.x,
      y: _viewTarget.y,
      z: _viewTarget.z,
      duration: 1.5,
      ease: 'power3.inOut'
    });
  }, [cameraPreset, frameShape]);

  // Camera on the pod
  useEffect(() => {
    if (sceneElementsRef.current) {
      sceneElementsRef.current.isFollowingCTD = isFollowingCTD;
    }
  }, [isFollowingCTD]);

  // The application keeps other things out of the way while the card of a part is open.
  useEffect(() => {
    if (onPartOpen) onPartOpen(!!selectedPartId);
  }, [selectedPartId]);

  // The card of a part says what it covers; off the desk the picture moves aside for it, so that the
  // part stands in the middle of what is left: to the left of a card at the side, above a sheet.
  const handleCover = useCallback((cover) => {
    const elements = sceneElementsRef.current;
    if (!elements) return;
    const frame = elements.frame;
    frame.coverRight = cover ? cover.right : 0;
    frame.coverBottom = cover ? cover.bottom : 0;
    const moves = cover && layoutRef.current !== 'desk';
    // Above a sheet the top strip takes its share too: the middle lies between the two.
    const strip = moves && cover.bottom > 0 ? document.querySelector('.tb')?.offsetHeight || 0 : 0;
    gsap.to(frame, {
      shiftX: moves ? cover.right / 2 : 0,
      shiftY: moves ? Math.max(0, (cover.bottom - strip) / 2) : 0,
      duration: 0.55,
      ease: 'power2.out',
      overwrite: true,
    });
  }, []);

  return (
    <div ref={containerRef} className="scene-stage">
      <div ref={cutRef} className="scene-cut" />

      <PartInspector
        selectedPartId={selectedPartId}
        hoveredPart={hoveredPart}
        onSelectPart={(id) => {
          if (selectPartRef.current) selectPartRef.current(id);
        }}
        onDeselectPart={() => {
          if (deselectPartRef.current) deselectPartRef.current();
        }}
        connectedPartPositions={connectedPartPositions}
        onCover={handleCover}
      />

      {/* The current, and one line that says which sea this visit opened on */}
      <CurrentDriftHUD
        selectedPartId={selectedPartId}
        isTourRunning={isTourRunning}
        sceneLine={sceneLine}
        sceneInfo={sceneInfo}
        telemetrySubscriberRef={telemetrySubscriberRef}
      />
    </div>
  );
}
