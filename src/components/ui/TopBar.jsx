import React, { useState, useEffect, useRef } from 'react';
import {
  Radio, BatteryMedium, Sun, MapPin, ChevronDown, Sliders, X, Play, Square, Zap, Flame,
  Snowflake, MoonStar, CloudDrizzle, RefreshCw, Gauge, Users
} from 'lucide-react';

/**
 * The strip along the top: where we are, which season, what the buoy is doing.
 *
 * One line, read from left to right: name of the work, place, season; then the slide show, the readouts of
 * the buoy (all simulated), the clock, and the two doors to settings and to the team.
 */
const SEASONS = [
  { id: 'summer', label: 'Summer', icon: Sun, desc: 'Midnight sun: light all day, open water between the floes' },
  { id: 'autumn', label: 'Autumn', icon: Snowflake, desc: 'Freeze-up: low sky, snow, the heaviest sea of the year' },
  { id: 'winter', label: 'Winter', icon: MoonStar, desc: 'Polar night: no sun, close pack, aurora in clear air' },
  { id: 'spring', label: 'Spring', icon: CloudDrizzle, desc: 'Thaw: broken cloud or sleet, the pack opening up' }
];

export default function TopBar({
  battery = 100.0,
  powerWatts = 1.35,
  solarWatts = 2.2,
  isBreaching,
  activeRegion,
  regionsList,
  onSelectRegion,
  sidebarOpen,
  onToggleSidebar,
  onStartTour,
  isTourRunning,
  tourSeconds,
  onExitTour,
  activeSeason = 'summer',
  onChangeSeason,
  isAutoSeasonCycle = false,
  onToggleAutoSeason,
  onOpenTeamDetails,
  qualityTier = 'high',
  onToggleQuality,
  heaterState = null,
  onSelectPart
}) {
  const [openMenu, setOpenMenu] = useState(null);
  const [timeStr, setTimeStr] = useState('');
  const regionRef = useRef(null);
  const seasonRef = useRef(null);

  useEffect(() => {
    const updateTime = () => setTimeStr(new Date().toISOString().substring(11, 19));
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      const inRegion = regionRef.current && regionRef.current.contains(event.target);
      const inSeason = seasonRef.current && seasonRef.current.contains(event.target);
      if (!inRegion && !inSeason) setOpenMenu(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('click', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('click', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const stationName = activeRegion?.shortName || 'PRYDZ BAY MIZ';
  const coordinates = activeRegion?.coordinates || "68°22'S, 76°45'E";
  const season = SEASONS.find((entry) => entry.id === activeSeason) || SEASONS[0];
  const SeasonIcon = season.icon;

  let heaterClass = '';
  let heaterText = null;
  let heaterTitle = '';
  if (heaterState) {
    const temperature = `${heaterState.temperature > 0 ? '+' : ''}${heaterState.temperature.toFixed(1)} °C`;
    if (heaterState.isTripped) {
      heaterClass = 'is-alarm';
      heaterText = 'CUT-OFF';
      heaterTitle = 'The thermal breaker has opened at +45 °C. Open the heater to inspect and reset it.';
    } else if (heaterState.isOverWattage) {
      heaterClass = 'is-warn';
      heaterText = 'OVER POWER';
      heaterTitle = `Load ${(heaterState.powerWatts + 0.65).toFixed(1)} W is above the limit of ${(heaterState.sourceLimitWatts || 14.8).toFixed(1)} W. Open the heater to inspect it.`;
    } else if (heaterState.isOverheat) {
      heaterClass = 'is-warn';
      heaterText = 'OVERHEAT';
      heaterTitle = `Pad at ${heaterState.temperature.toFixed(1)} °C, above +35 °C. Open the heater to inspect it.`;
    } else {
      heaterClass = heaterState.powerWatts > 0 ? 'is-active' : '';
      heaterText = temperature;
      heaterTitle = `Battery heater: pad at ${temperature}, drawing ${heaterState.powerWatts.toFixed(1)} W. Open the heater to inspect it.`;
    }
  }

  return (
    <header className="tb">
      <div className="tb-side tb-left">
        <div className="tb-brand">
          <span className="tb-brand-mark" aria-hidden="true" />
          <div className="tb-brand-text">
            <span className="tb-brand-name">Dhruva Setu</span>
            <span className="tb-brand-sub">SIH 26065 · Simulation</span>
          </div>
        </div>

        <div className="tb-select tb-select-place" ref={regionRef}>
          <button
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
          </button>
          {openMenu === 'region' && (
            <div className="tb-menu" role="listbox" aria-label="Place of the deployment">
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
                  <span className="tb-menu-name">{region.shortName || region.name}</span>
                  <span className="tb-menu-note">{region.coordinates} · {region.basin}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="tb-select tb-select-season" ref={seasonRef}>
          <button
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
          </button>
          {openMenu === 'season' && (
            <div className="tb-menu" role="listbox" aria-label="Season">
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
            </div>
          )}
        </div>

        <button
          type="button"
          className={`tb-toggle ${isAutoSeasonCycle ? 'is-on' : ''}`}
          aria-pressed={isAutoSeasonCycle}
          onClick={onToggleAutoSeason}
          title={isAutoSeasonCycle ? 'The seasons are changing by themselves. Press to hold this one.' : 'Let the seasons follow each other'}
        >
          <RefreshCw size={13} className={isAutoSeasonCycle ? 'tb-spin' : ''} aria-hidden="true" />
          <span>Cycle</span>
        </button>
      </div>

      <div className="tb-side tb-right">
        {isTourRunning ? (
          <button type="button" id="topbar-tour-btn" className="tb-tour is-running" onClick={onExitTour} title="Leave the slide show">
            <Square size={12} aria-hidden="true" />
            <span>End slides</span>
            <span className="tb-num">{tourSeconds} s</span>
          </button>
        ) : (
          <button type="button" id="topbar-tour-btn" className="tb-tour" onClick={onStartTour} title="The slide show: the system in two minutes">
            <Play size={12} aria-hidden="true" />
            <span>Slide show</span>
          </button>
        )}

        <div className="tb-readouts" aria-label="Readouts of the buoy, simulated">
          <div className="tb-readout" title={`Load ${powerWatts.toFixed(1)} W · solar ${solarWatts.toFixed(1)} W (simulated)`}>
            <Zap size={13} aria-hidden="true" />
            <span className="tb-num">{powerWatts.toFixed(1)}</span>
            <span className="tb-unit">W</span>
          </div>
          <div className={`tb-readout ${battery > 25 ? '' : 'is-alarm'}`} title={`Battery ${battery.toFixed(1)} % (simulated)`}>
            <BatteryMedium size={14} aria-hidden="true" />
            <span className="tb-num">{battery.toFixed(0)}</span>
            <span className="tb-unit">%</span>
          </div>
          {heaterState && (
            <button
              type="button"
              className={`tb-readout tb-readout-btn ${heaterClass}`}
              onClick={() => onSelectPart && onSelectPart('kapton_pads')}
              title={heaterTitle}
            >
              <Flame size={13} aria-hidden="true" />
              <span className="tb-num">{heaterText}</span>
            </button>
          )}
          <div className={`tb-readout tb-link ${isBreaching ? 'is-active' : ''}`} title={isBreaching ? 'A seal is at the surface: its tag is sending' : 'Radio link: listening'}>
            <Radio size={13} aria-hidden="true" />
            <span className="tb-num">{isBreaching ? 'UPLINK' : 'LISTEN'}</span>
          </div>
        </div>

        <button
          type="button"
          className="tb-chip"
          onClick={onToggleQuality}
          title={`Picture quality: ${qualityTier}. Press to change (high, medium, low).`}
        >
          <Gauge size={13} aria-hidden="true" />
          <span className="tb-num">{String(qualityTier).toUpperCase()}</span>
        </button>

        <div className="tb-clock" title="Coordinated universal time">
          <span className="tb-num">{timeStr}</span>
          <span className="tb-unit">UTC</span>
        </div>

        <button
          type="button"
          className={`tb-icon-btn ${sidebarOpen ? 'is-on' : ''}`}
          onClick={onToggleSidebar}
          title="Settings of the sea and of the picture"
          aria-label="Settings"
        >
          {sidebarOpen ? <X size={16} /> : <Sliders size={16} />}
        </button>
        <button
          type="button"
          className="tb-icon-btn"
          onClick={onOpenTeamDetails}
          title="Team Dhruva_1"
          aria-label="Team"
        >
          <Users size={16} />
        </button>
      </div>
    </header>
  );
}
