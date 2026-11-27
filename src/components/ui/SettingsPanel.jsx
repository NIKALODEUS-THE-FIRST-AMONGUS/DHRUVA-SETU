import React from 'react';
import { m } from 'framer-motion';
import { Sliders, X, RotateCcw, HelpCircle } from 'lucide-react';
import { useLayout } from './useLayout';
import { press, veil, fromRight, Sheet } from './motion';

const QUALITY = ['low', 'medium', 'high'];
const TONES = [['aces', 'Filmic (ACES)'], ['agx', 'Soft (AgX)']];

function Slider({ label, readout, ...input }) {
  return (
    <label className="set-item">
      <span className="set-item-head">
        <span>{label}</span>
        <span className="set-value">{readout}</span>
      </span>
      <input type="range" className="set-slider" aria-label={label} {...input} />
    </label>
  );
}

function Choice({ label, readout, options, current, onChoose }) {
  return (
    <div className="set-item">
      <span className="set-item-head">
        <span>{label}</span>
        <span className="set-value">{readout}</span>
      </span>
      <div className="set-choices" role="group" aria-label={label}>
        {options.map(([id, name]) => (
          <m.button
            {...press}
            key={id}
            type="button"
            className={`set-choice ${current === id ? 'is-current' : ''}`}
            aria-pressed={current === id}
            onClick={() => onChoose(id)}
          >
            {name}
          </m.button>
        ))}
      </div>
    </div>
  );
}

/**
 * The settings: three sliders of the sea in the picture, the picture itself, the guide, and a way
 * back to how it was. A drawer at the right edge; on a phone held upright, a panel from the bottom.
 */
export default function SettingsPanel({
  weather,
  onChangeWeather,
  picture,
  onChangeQuality,
  onChangeTone,
  onToggleVignette,
  onOpenGuide,
  onReset,
  onClose,
}) {
  const { layout } = useLayout();
  const asSheet = layout === 'phone';
  const quality = picture.quality || 'high';
  const tone = picture.toneMapping || 'aces';

  const head = (
    <header className="set-head">
      <div className="set-title">
        <Sliders size={16} aria-hidden="true" />
        <span>Settings</span>
      </div>
      <m.button {...press} type="button" className="set-close" onClick={onClose} aria-label="Close the settings">
        <X size={18} />
      </m.button>
    </header>
  );

  const body = (
    <>
      <section className="set-section">
        <h4 className="set-section-title">The sea in the picture</h4>
        <Slider
          label="Height of the waves"
          readout={`× ${weather.waveHeightScale.toFixed(2)}`}
          min="0.4"
          max="2.5"
          step="0.05"
          value={weather.waveHeightScale}
          onChange={(event) => onChangeWeather('waveHeightScale', parseFloat(event.target.value))}
        />
        <Slider
          label="Foam on the crests"
          readout={`${(weather.foamIntensity * 100).toFixed(0)} %`}
          min="0.2"
          max="2.0"
          step="0.05"
          value={weather.foamIntensity}
          onChange={(event) => onChangeWeather('foamIntensity', parseFloat(event.target.value))}
        />
        <Slider
          label="Ice in the picture"
          readout={`${(weather.iceFloeDensity * 100).toFixed(0)} %`}
          min="0.0"
          max="1.0"
          step="0.05"
          value={weather.iceFloeDensity}
          onChange={(event) => onChangeWeather('iceFloeDensity', parseFloat(event.target.value))}
        />
        <p className="set-note">
          These three change the picture only. The state of the buoy follows the scene of the visit and its season.
        </p>
      </section>

      <section className="set-section">
        <h4 className="set-section-title">The picture</h4>
        <Choice
          label="Quality"
          readout={quality}
          options={QUALITY.map((tier) => [tier, tier])}
          current={quality}
          onChoose={onChangeQuality}
        />
        <Choice
          label="Tone of the colours"
          readout={tone === 'agx' ? 'AgX' : 'ACES'}
          options={TONES}
          current={tone}
          onChoose={onChangeTone}
        />
        <label className="set-switch">
          <span>Dark corners and film grain</span>
          <input type="checkbox" checked={picture.vignette !== false} onChange={onToggleVignette} />
          <span className="set-switch-track" aria-hidden="true" />
        </label>
      </section>

      <section className="set-section">
        <h4 className="set-section-title">Help</h4>
        <p className="set-note">Six things to try, one at a time.</p>
        <m.button {...press} type="button" className="set-button" onClick={onOpenGuide}>
          <HelpCircle size={15} aria-hidden="true" />
          <span>Open the short guide</span>
        </m.button>
      </section>

      <section className="set-section">
        <h4 className="set-section-title">Start again</h4>
        <p className="set-note">Puts the sliders of the sea and the tone of the picture back as they were.</p>
        <m.button {...press} type="button" className="set-button" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          <span>Restore the settings</span>
        </m.button>
      </section>
    </>
  );

  return (
    <>
      <m.div className="sheet-veil" onClick={onClose} {...veil} />
      {asSheet ? (
        <Sheet className="set" label="Settings" onClose={onClose} head={head}>
          {body}
        </Sheet>
      ) : (
        <m.aside className="set" aria-label="Settings" {...fromRight}>
          {head}
          <div className="set-scroll">{body}</div>
        </m.aside>
      )}
    </>
  );
}
