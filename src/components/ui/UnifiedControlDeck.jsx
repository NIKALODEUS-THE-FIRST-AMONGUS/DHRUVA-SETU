import React, { useState, useEffect } from 'react';
import {
  Waves, Eye, Layers, Box, Cpu, Radio, ChevronLeft, ChevronRight,
  Crosshair, ArrowDownToLine, PackageOpen, CircleDot, LayoutGrid
} from 'lucide-react';
import { CONFIG } from '../../constants/config';
import { surfaceLayer } from '../../constants/surfaceLayer';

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

/**
 * The strip along the bottom: what the pod is doing, where the camera stands, what can be done.
 *
 *   left    the pod, the line paid out, the water at its probes, the seal tag (all simulated)
 *   middle  the seven views, one press each (keys 1 to 7, [ and ] to step)
 *   right   cast the pod, open the hull, keep the camera on the pod (key L)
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
  isTourRunning = false
}) {
  // On a narrow screen the views fold into a sheet that opens above the strip.
  const [sheetOpen, setSheetOpen] = useState(false);

  const probesOut = lineOut > 0.05;
  const probeDepth = lineOut + CONFIG.STOWED_PROBE_DEPTH_M;
  const water = surfaceLayer(season, probeDepth);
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

  const selectCam = (camId) => {
    onChangeCamera(camId);
    if (camId === 'ctd' && onEngageCTD) onEngageCTD();
    setSheetOpen(false);
  };
  const step = (direction) => selectCam(ALL_CAMS[(currentIndex + direction + ALL_CAMS.length) % ALL_CAMS.length].id);
  const toggleFollow = () => {
    if (isFollowingCTD) {
      if (onDisengageCTD) onDisengageCTD();
    } else if (onEngageCTD) {
      onEngageCTD();
    }
  };
  const toggleHull = () => {
    if (onToggleExploded) onToggleExploded(!explodedView);
  };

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
  }, [currentIndex, isFollowingCTD]);

  if (isTourRunning) return null;

  const ActiveIcon = activeCam.icon;
  const sealUp = !!sealBreachData?.isBreaching;
  const castTitle = !castAllowed
    ? sceneInfo.reason
    : isCasting
      ? 'A cast is under way'
      : 'Lower the pod until its probes are 10 m down, and bring it back. Shown ten times faster than the winch runs: a real cast takes about three minutes each way.';

  return (
    <div className="deck" role="region" aria-label="Readouts, views and controls">
      {sheetOpen && (
        <div className="deck-sheet" role="listbox" aria-label="Views">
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
                <Icon size={15} aria-hidden="true" />
                <span className="deck-sheet-name">{cam.fullName}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="deck-bar">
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

        <nav className="deck-cams" aria-label="Views">
          <button type="button" className="deck-step" onClick={() => step(-1)} title="Previous view ( [ )" aria-label="Previous view">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>

          <div className="deck-strip">
            {ALL_CAMS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                className={`deck-cam ${cam.id === activeCam.id ? 'is-current' : ''}`}
                aria-current={cam.id === activeCam.id ? 'true' : undefined}
                onClick={() => selectCam(cam.id)}
                title={`${cam.fullName} (key ${cam.num})`}
              >
                <span className="deck-key">{cam.num}</span>
                <span className="deck-cam-name">{cam.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="deck-current"
            onClick={() => setSheetOpen((open) => !open)}
            aria-expanded={sheetOpen}
            title={`${activeCam.fullName}. Press for all views.`}
          >
            <ActiveIcon size={15} aria-hidden="true" />
            <span className="deck-key">{activeCam.num}</span>
            <span className="deck-cam-name">{activeCam.label}</span>
            <LayoutGrid size={14} aria-hidden="true" />
          </button>

          <button type="button" className="deck-step" onClick={() => step(1)} title="Next view ( ] )" aria-label="Next view">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>

        <div className="deck-actions">
          {onCast && (
            <button
              type="button"
              className={`deck-action ${isCasting ? 'is-on' : ''}`}
              aria-pressed={isCasting}
              aria-disabled={!castAllowed}
              disabled={!castAllowed || isCasting}
              onClick={() => {
                onCast();
                selectCam('ctd');
              }}
              title={castTitle}
            >
              <ArrowDownToLine size={14} aria-hidden="true" />
              <span>{!castAllowed ? 'No cast' : isCasting ? 'Casting' : 'Cast'}</span>
            </button>
          )}
          {onToggleExploded && (
            <button
              type="button"
              className={`deck-action ${explodedView ? 'is-on' : ''}`}
              aria-pressed={explodedView}
              onClick={toggleHull}
              title={explodedView ? 'Close the hull' : 'Lift the lid, the hood of the winch and the deck out of the hull'}
            >
              <PackageOpen size={14} aria-hidden="true" />
              <span>{explodedView ? 'Hull open' : 'Open hull'}</span>
            </button>
          )}
          <button
            type="button"
            className={`deck-action ${isFollowingCTD ? 'is-on' : ''}`}
            aria-pressed={isFollowingCTD}
            onClick={toggleFollow}
            title={isFollowingCTD ? 'The camera stays on the pod. Press L to let go.' : 'Keep the camera on the pod ( L )'}
          >
            <Crosshair size={14} aria-hidden="true" />
            <span>{isFollowingCTD ? 'Following' : 'Follow pod'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
