import React, { useState, useEffect, useRef } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  Sun, MapPin, ChevronDown, Sliders, X, Play, Thermometer, Wind, Box,
  Snowflake, MoonStar, CloudDrizzle, RefreshCw, Gauge, Info
} from 'lucide-react';
import { press, dropDown, QUICK } from './motion';

/**
 * The strip along the top: where we are, which season, what the weather of this scene does to the buoy.
 *
 * One line, read from left to right: name of the work, place, season; then the slide show, the weather
 * of the scene (simulated), the temperature it gives inside the hull (calculated from it), the state
 * the ice rule puts the buoy in, and the two doors to the settings and to what this is.
 *
 * On a phone held upright the strip has two rows: name, state and the three doors above; place and
 * season below (`tb-where`, which is no box of its own on any other screen). The weather then stands
 * on the card of the drift (CurrentDriftHUD).
 */
// A temperature with its sign, and a true minus. A value that rounds to nothing has no sign.
export const signed = (value, digits = 1) => {
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return `${rounded < 0 ? '−' : '+'}${Math.abs(rounded).toFixed(digits)}`;
};

const SEASONS = [
  { id: 'summer', label: 'Summer', icon: Sun, desc: 'Midnight sun: light all day, open water between the floes' },
  { id: 'autumn', label: 'Autumn', icon: Snowflake, desc: 'Freeze-up: low sky, snow, the heaviest sea of the year' },
  { id: 'winter', label: 'Winter', icon: MoonStar, desc: 'Polar night: no sun, close pack, aurora in clear air' },
  { id: 'spring', label: 'Spring', icon: CloudDrizzle, desc: 'Thaw: broken cloud or sleet, the pack opening up' }
];

function TopBar({
  sceneInfo = null,
  activeRegion,
  regionsList,
  onSelectRegion,
  sidebarOpen,
  onToggleSidebar,
  onStartTour,
  activeSeason = 'summer',
  onChangeSeason,
  isAutoSeasonCycle = false,
  onToggleAutoSeason,
  onOpenTeamDetails,
  qualityTier = 'high',
  onToggleQuality,
  onMenuOpen
}) {
  const [openMenu, setOpenMenu] = useState(null);
  const regionRef = useRef(null);
  const seasonRef = useRef(null);

  // The application is told while a menu hangs from the strip, so that nothing else is laid on it.
  const menuIsOpen = openMenu !== null;
  useEffect(() => {
    if (!onMenuOpen) return undefined;
    onMenuOpen(menuIsOpen);
    return () => onMenuOpen(false);
  }, [menuIsOpen, onMenuOpen]);

  useEffect(() => {
    const closeOnOutsidePress = (event) => {
      const inRegion = regionRef.current && regionRef.current.contains(event.target);
      const inSeason = seasonRef.current && seasonRef.current.contains(event.target);
      if (!inRegion && !inSeason) setOpenMenu(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const stationName = activeRegion?.shortName || 'PRYDZ BAY';
  const coordinates = activeRegion?.coordinates || "68°22'S, 76°45'E";
  const season = SEASONS.find((entry) => entry.id === activeSeason) || SEASONS[0];
  const SeasonIcon = season.icon;

  return (
    <m.header
      className="tb"
      initial={{ y: -18, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -18, opacity: 0 }}
      transition={QUICK}
    >
      <div className="tb-side tb-left">
        <div className="tb-brand">
          <span className="tb-brand-mark" aria-hidden="true" />
          <div className="tb-brand-text">
            <span className="tb-brand-name">Dhruva Setu</span>
            <span className="tb-brand-sub">SIH 26065 · Simulation</span>
          </div>
        </div>

        <div className="tb-where">
          <div className="tb-select tb-select-place" ref={regionRef}>
            <m.button
              {...press}
              type="button"
              id="topbar-region-btn"
              className={`tb-select-btn ${openMenu === 'region' ? 'is-open' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'region'}
              onClick={() => setOpenMenu(openMenu === 'region' ? null : 'region')}
              title="Place of the deployment"
            >
              <MapPin size={14} aria-hidden="true" />
              <span className="tb-select-value">{stationName}</span>
              <span className="tb-select-note">{coordinates}</span>
              <ChevronDown size={14} className="tb-chevron" aria-hidden="true" />
            </m.button>
            <AnimatePresence>
              {openMenu === 'region' && (
                <m.div className="tb-menu" role="listbox" aria-label="Place of the deployment" {...dropDown}>
                  <div className="tb-menu-title">Place</div>
                  {(regionsList || []).map((region) => (
                    <button
                      type="button"
                      key={region.id}
                      role="option"
                      aria-selected={region.id === activeRegion?.id}
                      className={`tb-menu-item ${region.id === activeRegion?.id ? 'is-current' : ''}`}
                      onClick={() => {
                        if (onSelectRegion) onSelectRegion(region.id);
                        setOpenMenu(null);
                      }}
                    >
                      <span className="tb-menu-name">{region.name}</span>
                      <span className="tb-menu-note">{region.coordinates} · {region.description}</span>
                    </button>
                  ))}
                </m.div>
              )}
            </AnimatePresence>
          </div>

          <div className="tb-select tb-select-season" ref={seasonRef}>
            <m.button
              {...press}
              type="button"
              id="topbar-season-btn"
              className={`tb-select-btn ${openMenu === 'season' ? 'is-open' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'season'}
              onClick={() => setOpenMenu(openMenu === 'season' ? null : 'season')}
              title={season.desc}
            >
              <SeasonIcon size={14} aria-hidden="true" />
              <span className="tb-select-value">{season.label}</span>
              <ChevronDown size={14} className="tb-chevron" aria-hidden="true" />
            </m.button>
            <AnimatePresence>
              {openMenu === 'season' && (
                <m.div className="tb-menu" role="listbox" aria-label="Season" {...dropDown}>
                  <div className="tb-menu-title">Season at 68° south</div>
                  {SEASONS.map((entry) => {
                    const EntryIcon = entry.icon;
                    return (
                      <button
                        type="button"
                        key={entry.id}
                        role="option"
                        aria-selected={entry.id === activeSeason}
                        className={`tb-menu-item ${entry.id === activeSeason ? 'is-current' : ''}`}
                        onClick={() => {
                          if (onChangeSeason) onChangeSeason(entry.id);
                          setOpenMenu(null);
                        }}
                      >
                        <span className="tb-menu-name">
                          <EntryIcon size={14} aria-hidden="true" />
                          {entry.label}
                        </span>
                        <span className="tb-menu-note">{entry.desc}</span>
                      </button>
                    );
                  })}
                </m.div>
              )}
            </AnimatePresence>
          </div>

          <m.button
            {...press}
            type="button"
            className={`tb-toggle ${isAutoSeasonCycle ? 'is-on' : ''}`}
            aria-pressed={isAutoSeasonCycle}
            aria-label="Let the seasons follow each other"
            onClick={onToggleAutoSeason}
            title={isAutoSeasonCycle ? 'The seasons are changing by themselves. Press to hold this one.' : 'Let the seasons follow each other'}
          >
            <RefreshCw size={13} className={isAutoSeasonCycle ? 'tb-spin' : ''} aria-hidden="true" />
            <span>Cycle</span>
          </m.button>
        </div>
      </div>

      <div className="tb-side tb-right">
        <m.button
          {...press}
          type="button"
          id="topbar-tour-btn"
          className="tb-tour"
          aria-label="Slide show"
          onClick={onStartTour}
          title="The slide show: the design in two and a half minutes"
        >
          <Play size={12} aria-hidden="true" />
          <span>Slide show</span>
        </m.button>

        {sceneInfo && (
          <div className="tb-readouts" aria-label="Weather of the scene, simulated, and what it does to the buoy">
            <div className="tb-readout tb-readout-air" title="Air temperature in this scene (simulated weather)">
              <Thermometer size={13} aria-hidden="true" />
              <span className="tb-label">Air</span>
              <span className="tb-num">{signed(sceneInfo.airTemperature, 0)}</span>
              <span className="tb-unit">°C</span>
            </div>
            <div className="tb-readout tb-readout-wind" title="Wind in this scene (simulated weather)">
              <Wind size={13} aria-hidden="true" />
              <span className="tb-num">{sceneInfo.windSpeed.toFixed(0)}</span>
              <span className="tb-unit">m/s</span>
            </div>
            <div
              className={`tb-readout tb-readout-inside ${sceneInfo.insideTemperature < -2 ? 'is-warn' : ''}`}
              title="Inside the hull, calculated from the air and the sea: 10 mm of foam above the waterline, no heat of its own. The sea holds the hull near -2 °C whatever the air does; cells must not be charged there."
            >
              <Box size={13} aria-hidden="true" />
              <span className="tb-label">Inside</span>
              <span className="tb-num">{signed(sceneInfo.insideTemperature)}</span>
              <span className="tb-unit">°C</span>
            </div>
            <div
              className={`tb-readout tb-readout-state ${sceneInfo.state === 'ICE' ? 'is-active' : ''}`}
              title={sceneInfo.state === 'ICE'
                ? 'State ICE: the hull lies still in very close ice. The pod stays home and the buoy sends one status message a day.'
                : 'State NORMAL: the sea is open enough for the buoy to move with it.'}
            >
              <Snowflake size={13} aria-hidden="true" />
              <AnimatePresence mode="wait" initial={false}>
                <m.span
                  key={sceneInfo.state}
                  className="tb-num"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={QUICK}
                >
                  {sceneInfo.state}
                </m.span>
              </AnimatePresence>
            </div>
          </div>
        )}

        <m.button
          {...press}
          type="button"
          className="tb-chip"
          onClick={onToggleQuality}
          title={`Picture quality: ${qualityTier}. Press to change (high, medium, low).`}
        >
          <Gauge size={13} aria-hidden="true" />
          <span className="tb-num">{String(qualityTier).toUpperCase()}</span>
        </m.button>

        <m.button
          {...press}
          type="button"
          className={`tb-icon-btn ${sidebarOpen ? 'is-on' : ''}`}
          onClick={onToggleSidebar}
          title="Settings of the sea and of the picture"
          aria-label="Settings"
        >
          {sidebarOpen ? <X size={16} /> : <Sliders size={16} />}
        </m.button>
        <m.button
          {...press}
          type="button"
          className="tb-icon-btn"
          onClick={onOpenTeamDetails}
          title="What this is, and who made it"
          aria-label="About"
        >
          <Info size={16} />
        </m.button>
      </div>
    </m.header>
  );
}

export default React.memo(TopBar);
