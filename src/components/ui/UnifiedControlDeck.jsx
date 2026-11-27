import React, { useState, useEffect } from 'react';
import {
  Anchor, Waves, Eye, Layers, Box, Cpu, Radio, ChevronLeft, ChevronRight,
  Crosshair, ArrowDownToLine, PackageOpen, CircleDot, LayoutGrid
} from 'lucide-react';
import { CONFIG } from '../../constants/config';

// The eight views, in the order of their keys.
export const ALL_CAMS = [
  { id: 'wide', num: 1, label: 'Wide', fullName: 'The buoy in its sea', icon: Layers, group: 'SURFACE' },
  { id: 'buoy', num: 2, label: 'Buoy', fullName: 'Hull DHRUVA-H2.3 afloat', icon: CircleDot, group: 'SURFACE' },
  { id: 'electronics_a', num: 3, label: 'Lid', fullName: 'Lid, solar panels and antenna cap', icon: Radio, group: 'SURFACE' },
  { id: 'electronics', num: 4, label: 'Electronics', fullName: 'Electronics on the inspection table', icon: Cpu, group: 'SURFACE' },
  { id: 'electronics_c', num: 5, label: 'Keel', fullName: 'Keel can, cradle tube and ring keel', icon: Box, group: 'SUBSEA' },
  { id: 'ctd', num: 6, label: 'Pod', fullName: 'Profiling pod on its tether', icon: Waves, group: 'SUBSEA' },
  { id: 'seal', num: 7, label: 'Seals', fullName: 'Weddell seals carrying the tag', icon: Eye, group: 'BIOLOGGER' },
  { id: 'anchor', num: 8, label: 'Anchor', fullName: 'Mooring anchor on the sea floor', icon: Anchor, group: 'SUBSEA' }
];

export const CAMERA_GROUPS = ['SURFACE', 'SUBSEA', 'BIOLOGGER'].map((title) => ({
  title,
  cams: ALL_CAMS.filter((cam) => cam.group === title)
}));

/**
 * The strip along the bottom: what the instruments read, where the camera stands, what can be done.
 *
 *   left    line paid out, water temperature at the pod, the seal link (all simulated)
 *   middle  the eight views, one press each (keys 1 to 8, [ and ] to step)
 *   right   cast the pod, open the hull, keep the camera on the pod (key L)
 */
export default function UnifiedControlDeck({
  currentDepth,
  activeRegion,
  cameraPreset,
  onChangeCamera,
  sealBreachData,
  isFollowingCTD,
  onDisengageCTD,
  onEngageCTD,
  isAutoProfiling = false,
  onToggleAutoProfile,
  explodedView = false,
  onToggleExploded,
  isTourRunning = false
}) {
  // On a narrow screen the eight views fold into a sheet that opens above the strip.
  const [sheetOpen, setSheetOpen] = useState(false);

  const hydro = activeRegion?.hydrography || {
    haloclineDepth: CONFIG.HALOCLINE_DEPTH_M,
    surfaceTemp: CONFIG.HALOCLINE_T_SURF,
    deepTemp: CONFIG.HALOCLINE_T_DEEP,
    transitionWidth: 12.0
  };
  const mix = 1.0 / (1.0 + Math.exp(-(currentDepth - hydro.haloclineDepth) / (hydro.transitionWidth || 12.0)));
  const waterTemp = hydro.surfaceTemp + mix * (hydro.deepTemp - hydro.surfaceTemp);

  const currentIndex = Math.max(
    0,
    ALL_CAMS.findIndex(
      (cam) =>
        cam.id === cameraPreset ||
        (cam.id === 'electronics' && (cameraPreset === 'electronics_b' || cameraPreset === 'exploded')) ||
        (cam.id === 'electronics_a' && cameraPreset === 'opened')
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
      // Keys 1 to 7 are handled by the application; this strip adds the eighth view, the brackets and L.
      if (event.key === '8') {
        event.preventDefault();
        selectCam('anchor');
      } else if (event.key === '[') {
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
          <div className="deck-readout" title="Tether paid out by the winch (simulated)">
            <span className="deck-readout-label">Line out</span>
            <span className="deck-readout-value">
              {currentDepth.toFixed(0)}
              <span className="deck-unit">m</span>
            </span>
          </div>
          <div className="deck-readout" title="Water temperature at the depth of the pod (simulated)">
            <span className="deck-readout-label">Water</span>
            <span className="deck-readout-value">
              {waterTemp.toFixed(1)}
              <span className="deck-unit">°C</span>
            </span>
          </div>
          <div className={`deck-readout ${sealUp ? 'is-active' : ''}`} title="A tag can reach the buoy only while its seal is at the surface (simulated)">
            <span className="deck-readout-label">Seal tag</span>
            <span className="deck-readout-value deck-readout-text">{sealUp ? 'sending' : 'under water'}</span>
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
          {onToggleAutoProfile && (
            <button
              type="button"
              className={`deck-action ${isAutoProfiling ? 'is-on' : ''}`}
              aria-pressed={isAutoProfiling}
              onClick={() => {
                onToggleAutoProfile();
                if (!isAutoProfiling) selectCam('ctd');
              }}
              title={isAutoProfiling ? 'Stop the cast where it is' : 'Lower the pod to 200 m and bring it back, again and again'}
            >
              <ArrowDownToLine size={14} aria-hidden="true" />
              <span>{isAutoProfiling ? 'Casting' : 'Cast'}</span>
            </button>
          )}
          {onToggleExploded && (
            <button
              type="button"
              className={`deck-action ${explodedView ? 'is-on' : ''}`}
              aria-pressed={explodedView}
              onClick={toggleHull}
              title={explodedView ? 'Close the hull' : 'Lift the lid and the winch deck off the hull'}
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
