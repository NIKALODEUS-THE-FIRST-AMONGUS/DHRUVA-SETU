import React, { useState, useEffect, useRef } from 'react';
import { m } from 'framer-motion';
import { Navigation } from 'lucide-react';
import { currentModel } from '../../constants/currentModel';
import { useLayout } from './useLayout';
import { signed } from './TopBar';
import { QUICK } from './motion';

/**
 * Where the sea carries the buoy, and one line that names the sea this visit opened on.
 *
 * The buoy is not moored: it drifts with the water it floats in, and that drift is what its GNSS
 * receiver would report from one fix to the next.
 *
 * Every visit draws its own scene: sun, air, sea state, ice and snow. The scene is not chosen with a
 * button; it comes with the visit, as weather does. (`?seed=` in the address repeats one.)
 * The numbers are sent here by the scene four times a second, so the 3D loop never waits on React.
 *
 * On a phone held upright the top strip has no room for the weather; it stands here instead.
 */
const CurrentDriftHUD = React.memo(function CurrentDriftHUD({
  selectedPartId,
  isTourRunning,
  sceneLine = '',
  sceneInfo = null,
  telemetrySubscriberRef
}) {
  const { layout } = useLayout();
  const [telemetry, setTelemetry] = useState(() => {
    const initData = currentModel.get(0);
    return {
      headingDeg: initData.headingDeg,
      speedMps: initData.speedMps,
      speedCmpSec: initData.speedCmpSec,
      seed: currentModel.getSeed(),
      seasonName: initData.seasonName
    };
  });

  useEffect(() => {
    if (telemetrySubscriberRef) {
      telemetrySubscriberRef.current = (data) => setTelemetry(data);
    }
    return () => {
      if (telemetrySubscriberRef) {
        telemetrySubscriberRef.current = null;
      }
    };
  }, [telemetrySubscriberRef]);

  // The needle turns the short way round: from 359° to 1° is two degrees, not 358.
  const turned = useRef(telemetry.headingDeg);
  const step = ((telemetry.headingDeg - turned.current + 540) % 360) - 180;
  turned.current += step;

  if (selectedPartId || isTourRunning) return null;

  return (
    <m.div
      id="current-drift-hud"
      className="hud"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={QUICK}
    >
      <div
        className="hud-dial"
        title={`The buoy drifts toward ${telemetry.headingDeg.toFixed(0)}° with the surface current (simulated)`}
      >
        <span className="hud-cardinal is-north">N</span>
        <span className="hud-cardinal is-south">S</span>
        <span className="hud-cardinal is-west">W</span>
        <span className="hud-cardinal is-east">E</span>
        <m.div className="hud-needle" animate={{ rotate: turned.current }} transition={{ duration: 0.25, ease: 'easeOut' }}>
          <Navigation size={16} aria-hidden="true" />
        </m.div>
      </div>

      <div className="hud-words">
        <div className="hud-eyebrow">Drift · simulated</div>
        <div className="hud-values">
          <span id="current-heading-val" className="hud-heading">
            {telemetry.headingDeg.toFixed(0)}°
          </span>
          <span id="current-speed-val" className="hud-speed">
            {telemetry.speedCmpSec.toFixed(1)} cm/s
          </span>
        </div>
        {layout === 'phone' && sceneInfo ? (
          <div className="hud-weather" title="Weather of the scene (simulated), and the temperature it gives inside the hull (calculated)">
            <span>air {signed(sceneInfo.airTemperature, 0)} °C</span>
            <span>wind {sceneInfo.windSpeed.toFixed(0)} m/s</span>
            <span className={sceneInfo.insideTemperature < -2 ? 'is-warn' : ''}>inside {signed(sceneInfo.insideTemperature)} °C</span>
          </div>
        ) : (
          sceneLine && (
            <div id="scene-line" className="hud-line" title={`Scene ${telemetry.seed}`}>
              {sceneLine}
            </div>
          )
        )}
      </div>
    </m.div>
  );
});

export default CurrentDriftHUD;
