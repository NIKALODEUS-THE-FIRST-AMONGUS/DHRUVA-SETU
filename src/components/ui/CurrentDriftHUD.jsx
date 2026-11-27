import React, { useState, useEffect } from 'react';
import { Navigation } from 'lucide-react';
import { currentModel } from '../../constants/currentModel';

/**
 * Where the sea carries the buoy, and one line that names the sea this visit opened on.
 *
 * The buoy is not moored: it drifts with the water it floats in, and that drift is what its GNSS
 * receiver would report from one fix to the next.
 *
 * Every visit draws its own scene: sun, air, sea state, ice and snow. The scene is not chosen with a
 * button; it comes with the visit, as weather does. (`?seed=` in the address repeats one.)
 * The numbers are sent here by the scene four times a second, so the 3D loop never waits on React.
 */
const CurrentDriftHUD = React.memo(function CurrentDriftHUD({
  selectedPartId,
  isTourRunning,
  sceneLine = '',
  telemetrySubscriberRef
}) {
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

  return (
    <div
      id="current-drift-hud"
      className={`current-drift-hud ${selectedPartId ? 'part-inspecting' : ''} ${isTourRunning ? 'tour-active' : ''}`}
    >
      <div
        className="current-compass-dial"
        title={`The buoy drifts toward ${telemetry.headingDeg.toFixed(0)}° with the surface current (simulated)`}
      >
        <span className="compass-cardinal compass-n">N</span>
        <span className="compass-cardinal compass-s">S</span>
        <span className="compass-cardinal compass-w">W</span>
        <span className="compass-cardinal compass-e">E</span>
        <div
          className="compass-needle"
          style={{
            transform: `rotate(${telemetry.headingDeg}deg)`,
            transformOrigin: 'center center',
            transition: 'transform 0.25s ease-out'
          }}
        >
          <Navigation size={17} className="needle-icon" />
        </div>
      </div>

      <div className="current-readout-col">
        <div className="current-readout-eyebrow">Drift · simulated</div>
        <div className="current-readout-values">
          <span id="current-heading-val" className="current-heading-val">
            {telemetry.headingDeg.toFixed(0)}°
          </span>
          <span id="current-speed-val" className="current-speed-val">
            {telemetry.speedCmpSec.toFixed(1)} cm/s
          </span>
        </div>
        {sceneLine && (
          <div id="scene-line" className="current-scene-line" title={`Scene ${telemetry.seed}`}>
            {sceneLine}
          </div>
        )}
      </div>
    </div>
  );
});

export default CurrentDriftHUD;
