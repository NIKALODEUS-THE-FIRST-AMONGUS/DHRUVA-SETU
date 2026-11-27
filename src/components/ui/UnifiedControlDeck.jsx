import React, { useState, useEffect, useRef, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  Waves, Eye, Layers, Box, Cpu, Radio, ChevronLeft, ChevronRight, ChevronUp,
  Crosshair, ArrowDownToLine, PackageOpen, CircleDot
} from 'lucide-react';
import { CONFIG } from '../../constants/config';
import { surfaceLayer } from '../../constants/surfaceLayer';
import { useLayout } from './useLayout';
import { press, GLIDE, QUICK, Sheet } from './motion';

// The seven views, in the order of their keys.
export const ALL_CAMS = [
  { id: 'wide', num: 1, label: 'Wide', fullName: 'The buoy in its sea', icon: Layers },
  { id: 'buoy', num: 2, label: 'Buoy', fullName: 'Hull DHRUVA-H2.3 afloat', icon: CircleDot },
  { id: 'lid', num: 3, label: 'Lid', fullName: 'The lid, from above', icon: Radio },
  { id: 'electronics', num: 4, label: 'Electronics', fullName: 'On the bench: lid off, the carrier board lifted out', icon: Cpu },
  { id: 'keel', num: 5, label: 'Keel', fullName: 'Under water: keel can, cradle tube and ring keel', icon: Box },
  { id: 'ctd', num: 6, label: 'Pod', fullName: 'The profiling pod on its line', icon: Waves },
  { id: 'seal', num: 7, label: 'Seals', fullName: 'Weddell seals, and the idea of a tag', icon: Eye },
];

const POD_WORDS = {
  stowed: 'stowed',
  measuring: 'measuring',
  down: 'going down',
  dwell: 'at 10 m',
  up: 'coming up',
  moving: 'moving',
};

/** What the pod is doing and what its probes read (all simulated). It changes many times a second. */
const DeckReadouts = React.memo(function DeckReadouts({ lineOut, podState, season, sealUp }) {
  const probesOut = lineOut > 0.05;
  const probeDepth = lineOut + CONFIG.STOWED_PROBE_DEPTH_M;
  const water = surfaceLayer(season, probeDepth);
  const isCasting = podState === 'down' || podState === 'dwell' || podState === 'up';
  return (
    <div className="deck-readouts" aria-label="Readouts, simulated">
      <div className={`deck-readout ${isCasting ? 'is-active' : ''}`} title="Where the pod is: stowed in its tube, measuring just under the hull, or on a cast (simulated)">
        <span className="deck-readout-label">Pod</span>
        <span className="deck-readout-value deck-readout-text">{POD_WORDS[podState] || podState}</span>
      </div>
      <div className="deck-readout" title="Line off the drum, counted from the pod stowed in its tube (simulated)">
        <span className="deck-readout-label">Line out</span>
        <span className="deck-readout-value">
          {lineOut < 1 ? lineOut.toFixed(2) : lineOut.toFixed(1)}
          <span className="deck-unit">m</span>
        </span>
      </div>
      <div
        className="deck-readout"
        title={probesOut
          ? `Water at the probes, ${probeDepth.toFixed(1)} m down: ${water.temperature.toFixed(2)} °C, salinity ${water.salinity.toFixed(1)} (simulated)`
          : 'The pod is in its dry tube: its probes are not in the water'}
      >
        <span className="deck-readout-label">Water</span>
        <span className="deck-readout-value">
          {probesOut ? water.temperature.toFixed(1) : '–'}
          <span className="deck-unit">°C</span>
        </span>
      </div>
      <div className={`deck-readout ${sealUp ? 'is-active' : ''}`} title="An idea of the entry: a tag could reach the buoy only while its seal is at the surface (simulated)">
        <span className="deck-readout-label">Seal tag</span>
        <span className="deck-readout-value deck-readout-text">{sealUp ? 'at the surface' : 'under water'}</span>
      </div>
    </div>
  );
});

/** The seven views: all on the strip where there is room, behind one button where there is not. */
const DeckViews = React.memo(function DeckViews({ activeId, folded, sheetOpen, onSelect, onStep, onToggleSheet }) {
  const activeCam = ALL_CAMS.find((cam) => cam.id === activeId) || ALL_CAMS[0];
  const ActiveIcon = activeCam.icon;
  return (
    <nav className="deck-cams" aria-label="Views">
      <m.button {...press} type="button" className="deck-step" onClick={() => onStep(-1)} title="Previous view ( [ )" aria-label="Previous view">
        <ChevronLeft size={16} aria-hidden="true" />
      </m.button>

      {folded ? (
        <m.button
          {...press}
          type="button"
          className="deck-current"
          onClick={onToggleSheet}
          aria-expanded={sheetOpen}
          aria-label={`View ${activeCam.num}, ${activeCam.label}. All views`}
          title={`${activeCam.fullName}. Press for all views.`}
        >
          <ActiveIcon size={16} aria-hidden="true" />
          <span className="deck-key">{activeCam.num}</span>
          <span className="deck-cam-name">{activeCam.label}</span>
          <ChevronUp size={15} className={`deck-current-chevron ${sheetOpen ? 'is-open' : ''}`} aria-hidden="true" />
        </m.button>
      ) : (
        <div className="deck-strip">
          {ALL_CAMS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              className={`deck-cam ${cam.id === activeCam.id ? 'is-current' : ''}`}
              aria-current={cam.id === activeCam.id ? 'true' : undefined}
              onClick={() => onSelect(cam.id)}
              title={`${cam.fullName} (key ${cam.num})`}
            >
              {cam.id === activeCam.id && <m.span layoutId="deck-cam-mark" className="deck-cam-mark" transition={GLIDE} />}
              <span className="deck-key">{cam.num}</span>
              <span className="deck-cam-name">{cam.label}</span>
            </button>
          ))}
        </div>
      )}

      <m.button {...press} type="button" className="deck-step" onClick={() => onStep(1)} title="Next view ( ] )" aria-label="Next view">
        <ChevronRight size={16} aria-hidden="true" />
      </m.button>
    </nav>
  );
});

/**
 * Cast the pod, open the hull, keep the camera on the pod. Where there is room for the symbol only,
 * the word is still the name of the button; the long explanation is its tip.
 */
const DeckActions = React.memo(function DeckActions({ castAllowed, isCasting, castTitle, explodedView, isFollowingCTD, onCast, onToggleHull, onToggleFollow }) {
  const castWord = !castAllowed ? 'No cast' : isCasting ? 'Casting' : 'Cast';
  const hullWord = explodedView ? 'Hull open' : 'Open hull';
  const followWord = isFollowingCTD ? 'Following' : 'Follow pod';
  return (
    <div className="deck-actions">
      <m.button
        {...press}
        type="button"
        className={`deck-action ${isCasting ? 'is-on' : ''}`}
        aria-label={castWord}
        aria-pressed={isCasting}
        aria-disabled={!castAllowed}
        disabled={!castAllowed || isCasting}
        onClick={onCast}
        title={castTitle}
      >
        <ArrowDownToLine size={16} aria-hidden="true" />
        <m.span key={castWord} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={QUICK}>
          {castWord}
        </m.span>
      </m.button>
      <m.button
        {...press}
        type="button"
        className={`deck-action ${explodedView ? 'is-on' : ''}`}
        aria-label={hullWord}
        aria-pressed={explodedView}
        onClick={onToggleHull}
        title={explodedView ? 'Close the hull' : 'Lift the lid, the hood of the winch and the deck out of the hull'}
      >
        <PackageOpen size={16} aria-hidden="true" />
        <m.span key={hullWord} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={QUICK}>
          {hullWord}
        </m.span>
      </m.button>
      <m.button
        {...press}
        type="button"
        className={`deck-action ${isFollowingCTD ? 'is-on' : ''}`}
        aria-label={followWord}
        aria-pressed={isFollowingCTD}
        onClick={onToggleFollow}
        title={isFollowingCTD ? 'The camera stays on the pod. Press L to let go.' : 'Keep the camera on the pod ( L )'}
      >
        <Crosshair size={16} aria-hidden="true" />
        <m.span key={followWord} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={QUICK}>
          {followWord}
        </m.span>
      </m.button>
    </div>
  );
});

/**
 * The strip along the bottom: what the pod is doing, where the camera stands, what can be done.
 *
 *   desk    one row: readouts, the seven views, the three actions (keys 1 to 7, [ and ], L)
 *   tablet  two rows: readouts and actions above, the seven views with their names below
 *   phone   two rows: readouts above; below, one button for the views and the three actions
 *   short   one row, the views behind one button
 *
 * The strip leaves the screen for the slide show, and (`away`) while a panel has come up over its place.
 */
export default function UnifiedControlDeck({
  lineOut = 0,
  podState = 'stowed',
  season = 'summer',
  sceneInfo = null,
  onCast,
  cameraPreset,
  onChangeCamera,
  sealBreachData,
  isFollowingCTD,
  onDisengageCTD,
  onEngageCTD,
  explodedView = false,
  onToggleExploded,
  isTourRunning = false,
  away = false
}) {
  const { layout } = useLayout();
  const folded = layout === 'phone' || layout === 'short';
  const [sheetOpen, setSheetOpen] = useState(false);

  const isCasting = podState === 'down' || podState === 'dwell' || podState === 'up';
  const castAllowed = sceneInfo ? sceneInfo.castAllowed : true;

  const currentIndex = Math.max(
    0,
    ALL_CAMS.findIndex(
      (cam) =>
        cam.id === cameraPreset ||
        (cam.id === 'electronics' && (cameraPreset === 'electronics_b' || cameraPreset === 'exploded')) ||
        (cam.id === 'lid' && (cameraPreset === 'electronics_a' || cameraPreset === 'opened')) ||
        (cam.id === 'keel' && cameraPreset === 'electronics_c')
    )
  );
  const activeCam = ALL_CAMS[currentIndex];

  // The newest of everything the handlers need, so that the handlers themselves never change and
  // the views and the actions are not drawn again each time the line moves.
  const latest = useRef({});
  latest.current = { currentIndex, isFollowingCTD, explodedView, onChangeCamera, onEngageCTD, onDisengageCTD, onToggleExploded, onCast };

  const selectCam = useCallback((camId) => {
    const now = latest.current;
    now.onChangeCamera(camId);
    if (camId === 'ctd' && now.onEngageCTD) now.onEngageCTD();
    setSheetOpen(false);
  }, []);
  const step = useCallback((direction) => {
    selectCam(ALL_CAMS[(latest.current.currentIndex + direction + ALL_CAMS.length) % ALL_CAMS.length].id);
  }, [selectCam]);
  const toggleFollow = useCallback(() => {
    const now = latest.current;
    if (now.isFollowingCTD) {
      if (now.onDisengageCTD) now.onDisengageCTD();
    } else if (now.onEngageCTD) {
      now.onEngageCTD();
    }
  }, []);
  const toggleHull = useCallback(() => {
    const now = latest.current;
    if (now.onToggleExploded) now.onToggleExploded(!now.explodedView);
  }, []);
  const cast = useCallback(() => {
    latest.current.onCast();
    selectCam('ctd');
  }, [selectCam]);
  const toggleSheet = useCallback(() => setSheetOpen((open) => !open), []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName) || event.target?.isContentEditable) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      // Keys 1 to 7 are handled by the application; this strip adds the brackets and L.
      if (event.key === '[') {
        event.preventDefault();
        step(-1);
      } else if (event.key === ']') {
        event.preventDefault();
        step(1);
      } else if (event.key === 'l' || event.key === 'L') {
        event.preventDefault();
        toggleFollow();
      } else if (event.key === 'Escape') {
        setSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, toggleFollow]);

  // A sheet that was open when the screen turned has no button to close it on the wide strip.
  useEffect(() => {
    if (!folded) setSheetOpen(false);
  }, [folded]);

  const gone = isTourRunning || away;

  const sealUp = !!sealBreachData?.isBreaching;
  const castTitle = !castAllowed
    ? sceneInfo.reason
    : isCasting
      ? 'A cast is under way'
      : 'Lower the pod until its probes are 10 m down, and bring it back. Shown ten times faster than the winch runs: a real cast takes about three minutes each way.';

  return (
    <>
      <AnimatePresence>
        {sheetOpen && folded && !gone && (
          <React.Fragment key="views">
            <m.div
              className="sheet-veil is-light"
              onClick={() => setSheetOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            />
            <Sheet
              className="deck-sheet"
              label="Views"
              onClose={() => setSheetOpen(false)}
              head={<span className="sheet-title">Seven views</span>}
            >
              <div className="deck-sheet-list" role="listbox" aria-label="Views">
                {ALL_CAMS.map((cam) => {
                  const Icon = cam.icon;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      role="option"
                      aria-selected={cam.id === activeCam.id}
                      className={`deck-sheet-item ${cam.id === activeCam.id ? 'is-current' : ''}`}
                      onClick={() => selectCam(cam.id)}
                    >
                      <span className="deck-key">{cam.num}</span>
                      <Icon size={17} aria-hidden="true" />
                      <span className="deck-sheet-words">
                        <span className="deck-sheet-label">{cam.label}</span>
                        <span className="deck-sheet-name">{cam.fullName}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Sheet>
          </React.Fragment>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!gone && (
          <m.div
            key="deck"
            className="deck"
            role="region"
            aria-label="Readouts, views and controls"
            initial={{ y: 22, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 22, opacity: 0 }}
            transition={QUICK}
          >
            <div className="deck-bar">
              <DeckReadouts lineOut={lineOut} podState={podState} season={season} sealUp={sealUp} />
              <DeckViews
                activeId={activeCam.id}
                folded={folded}
                sheetOpen={sheetOpen}
                onSelect={selectCam}
                onStep={step}
                onToggleSheet={toggleSheet}
              />
              <DeckActions
                castAllowed={castAllowed}
                isCasting={isCasting}
                castTitle={castTitle}
                explodedView={explodedView}
                isFollowingCTD={isFollowingCTD}
                onCast={cast}
                onToggleHull={toggleHull}
                onToggleFollow={toggleFollow}
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
