import React, { useState, useEffect, useRef } from 'react';
import VFXScene from './components/3d/VFXScene';
import TopBar from './components/ui/TopBar';
import UnifiedControlDeck from './components/ui/UnifiedControlDeck';
import TourPresentationOverlay from './components/ui/TourPresentationOverlay';
import TeamDetailsModal from './components/ui/TeamDetailsModal';
import OnboardingTutorial from './components/ui/OnboardingTutorial';
import { CONFIG } from './constants/config';
import { POLAR_REGIONS, DEFAULT_REGION_ID } from './constants/polarRegions';
import { SLIDES, SLIDE_SECONDS, TOUR_SECONDS } from './constants/slides';
import { currentModel } from './constants/currentModel';
import { seasonFromSeed } from './components/3d/scenePresets';
import { Sliders, X, Sparkles, RotateCcw, HelpCircle } from 'lucide-react';

const SEASONS = ['summer', 'autumn', 'winter', 'spring'];

// Names a link may use for a view (?view=...), and the names older links used.
const VIEW_NAMES = {
  wide: 'wide',
  buoy: 'buoy',
  lid: 'lid',
  top: 'lid',
  parta: 'lid',
  electronics_a: 'lid',
  electronics: 'electronics',
  inside: 'electronics',
  partb: 'electronics',
  electronics_b: 'electronics',
  keel: 'keel',
  partc: 'keel',
  electronics_c: 'keel',
  ctd: 'ctd',
  pod: 'ctd',
  seal: 'seal',
  station: 'station',
  opened: 'opened',
};

const regionSliders = (region) => ({
  waveHeightScale: region.seaPhysics.waveHeightMult,
  foamIntensity: region.seaPhysics.foamIntensity,
  iceFloeDensity: region.seaPhysics.iceFloeDensity,
});

const savedQuality = () => {
  try {
    return localStorage.getItem('dhruva_quality_tier') || 'high';
  } catch {
    return 'high';
  }
};

export default function App() {
  // What the address asks for: ?area=bharati&season=summer&view=keel (and ?seed=, read by the scene).
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const areaParam = urlParams?.get('area')?.toLowerCase() || '';
  const seasonParam = urlParams?.get('season')?.toLowerCase();
  const viewParam = urlParams?.get('view')?.toLowerCase();

  const initialArea = areaParam.startsWith('bharati') ? 'bharati_station' : DEFAULT_REGION_ID;
  // A visitor who names no season gets the one drawn with the scene of this visit.
  const initialSeason = SEASONS.includes(seasonParam) ? seasonParam : seasonFromSeed(currentModel.getSeed());
  const initialView = VIEW_NAMES[viewParam] || 'wide';

  // ── Place, and the three sliders of its sea ──
  const [activeRegionId, setActiveRegionId] = useState(initialArea);
  const activeRegion = POLAR_REGIONS[activeRegionId] || POLAR_REGIONS[DEFAULT_REGION_ID];
  const [regionWeathers, setRegionWeathers] = useState(() => ({
    prydz_bay_miz: regionSliders(POLAR_REGIONS.prydz_bay_miz),
    bharati_station: regionSliders(POLAR_REGIONS.bharati_station),
  }));
  const activeWeather = regionWeathers[activeRegionId] || regionWeathers[DEFAULT_REGION_ID];
  const updateActiveWeather = (key, value) => {
    setRegionWeathers((previous) => ({
      ...previous,
      [activeRegionId]: { ...previous[activeRegionId], [key]: value },
    }));
  };

  // ── Season and the scene it gives ──
  const [activeSeason, setActiveSeason] = useState(initialSeason);
  const [isAutoSeasonCycle, setIsAutoSeasonCycle] = useState(false);
  // What the scene of this visit means for the buoy: weather, state, whether it may cast.
  const [sceneInfo, setSceneInfo] = useState(null);
  const sceneInfoRef = useRef(sceneInfo);
  sceneInfoRef.current = sceneInfo;

  useEffect(() => {
    if (!isAutoSeasonCycle) return undefined;
    const timer = setInterval(() => {
      setActiveSeason((previous) => SEASONS[(SEASONS.indexOf(previous) + 1) % SEASONS.length]);
    }, 18000);
    return () => clearInterval(timer);
  }, [isAutoSeasonCycle]);

  // ── The pod on its line ──
  // `lineOut` is the line off the drum in metres, from the pod stowed in its tube. A cast goes down,
  // waits and comes back to the measuring position. In the ice state, and whenever it is too cold
  // inside the hull, the pod is brought home and stays there (the ice rule of the project file).
  const [lineOut, setLineOut] = useState(0);
  const [castPhase, setCastPhase] = useState('idle'); // idle | down | dwell | up
  const castAllowed = sceneInfo ? sceneInfo.castAllowed : false;
  const castAtDepth = castPhase === 'down' || castPhase === 'dwell';
  const lineTarget = !castAllowed ? 0 : castAtDepth ? CONFIG.LINE_CAST_M : CONFIG.LINE_MEASURING_M;

  useEffect(() => {
    if (!castAllowed && castPhase !== 'idle') setCastPhase('idle');
  }, [castAllowed, castPhase]);

  useEffect(() => {
    const timer = setInterval(() => {
      setLineOut((previous) => {
        const gap = lineTarget - previous;
        if (Math.abs(gap) < 0.001) return lineTarget;
        // The short move between stowed and measuring runs at the pace of the winch; a cast is
        // shown faster, as the button says.
        const casting = previous > 0.3 || lineTarget > 0.3;
        const speed = CONFIG.WINCH_SPEED_MS * (casting ? CONFIG.CAST_TIME_LAPSE : 1.5);
        return previous + Math.sign(gap) * Math.min(Math.abs(gap), speed * 0.05);
      });
    }, 50);
    return () => clearInterval(timer);
  }, [lineTarget]);

  useEffect(() => {
    if (castPhase === 'down' && lineOut >= CONFIG.LINE_CAST_M - 0.001) {
      setCastPhase('dwell');
    } else if (castPhase === 'up' && lineOut <= CONFIG.LINE_MEASURING_M + 0.001) {
      setCastPhase('idle');
    }
  }, [castPhase, lineOut]);

  useEffect(() => {
    if (castPhase !== 'dwell') return undefined;
    const timer = setTimeout(() => setCastPhase('up'), CONFIG.CAST_DWELL_S * 1000);
    return () => clearTimeout(timer);
  }, [castPhase]);

  const startCast = () => {
    if (sceneInfoRef.current?.castAllowed) setCastPhase((phase) => (phase === 'idle' ? 'down' : phase));
  };

  let podState = 'moving';
  if (castPhase !== 'idle') podState = castPhase;
  else if (lineOut < 0.005) podState = 'stowed';
  else if (Math.abs(lineOut - CONFIG.LINE_MEASURING_M) < 0.005) podState = 'measuring';

  // ── Lens ──
  const [cameraPreset, setCameraPreset] = useState(initialView);
  const [explodedView, setExplodedView] = useState(false);
  const [isFollowingCTD, setIsFollowingCTD] = useState(false);
  const [sealBreachData, setSealBreachData] = useState({ isBreaching: false, sealDepth: 20 });

  const handleCameraChange = (preset) => {
    setCameraPreset(preset);
    setExplodedView(false);
    setIsFollowingCTD(preset === 'ctd');
  };

  // ── Picture ──
  const [vfxSettings, setVfxSettings] = useState(() => ({ vignette: true, toneMapping: 'aces', quality: savedQuality() }));
  const setQuality = (tier) => {
    setVfxSettings((previous) => ({ ...previous, quality: tier }));
    try {
      localStorage.setItem('dhruva_quality_tier', tier);
    } catch {
      // Not kept: the next visit starts on "high" again.
    }
  };

  // ── Panels: one at a time ──
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);
  const [showTutorialInvite, setShowTutorialInvite] = useState(false);

  const handleToggleSidebar = () => {
    setSidebarOpen((previous) => !previous);
    setShowTeamModal(false);
  };
  const handleOpenTeamModal = () => {
    setShowTeamModal(true);
    setSidebarOpen(false);
  };
  const handleResetDefaults = () => {
    setRegionWeathers({
      prydz_bay_miz: regionSliders(POLAR_REGIONS.prydz_bay_miz),
      bharati_station: regionSliders(POLAR_REGIONS.bharati_station),
    });
    setVfxSettings((previous) => ({ ...previous, vignette: true, toneMapping: 'aces' }));
  };

  // A first-time visitor is offered the guide, a moment after the picture has appeared.
  useEffect(() => {
    try {
      if (!localStorage.getItem('dhruva_setu_onboarded_v2')) {
        const timer = setTimeout(() => setShowTutorialInvite(true), 2500);
        return () => clearTimeout(timer);
      }
    } catch {
      // No storage: no invitation.
    }
    return undefined;
  }, []);

  // ── Slide show ──
  const [isTourRunning, setIsTourRunning] = useState(false);
  const [tourSeconds, setTourSeconds] = useState(0);
  const seasonBeforeTour = useRef(null);
  const slideIndex = isTourRunning ? Math.min(SLIDES.length - 1, Math.floor(tourSeconds / SLIDE_SECONDS)) : -1;

  useEffect(() => {
    if (!isTourRunning) return undefined;
    const timer = setInterval(() => {
      setTourSeconds((previous) => {
        if (previous + 1 >= TOUR_SECONDS) {
          setIsTourRunning(false);
          return 0;
        }
        return previous + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isTourRunning]);

  // Each slide sets the scene it speaks of.
  useEffect(() => {
    if (slideIndex < 0) return undefined;
    const slide = SLIDES[slideIndex];
    if (slide.place) setActiveRegionId(slide.place);
    if (slide.season) setActiveSeason(slide.season);
    setExplodedView(false);
    setCameraPreset(slide.view);
    setIsFollowingCTD(slide.view === 'ctd');
    if (!slide.cast) return undefined;
    // The cast starts once the scene of the slide has been drawn and the pod is out of its tube.
    const timer = setTimeout(startCast, 2200);
    return () => clearTimeout(timer);
  }, [slideIndex]);

  // When the slides end, the visitor gets the season of the visit back.
  useEffect(() => {
    if (isTourRunning || !seasonBeforeTour.current) return;
    setActiveSeason(seasonBeforeTour.current);
    seasonBeforeTour.current = null;
    setCameraPreset('wide');
    setIsFollowingCTD(false);
  }, [isTourRunning]);

  const handleStartTour = () => {
    seasonBeforeTour.current = activeSeason;
    setSidebarOpen(false);
    setShowTeamModal(false);
    setShowTutorialModal(false);
    setIsAutoSeasonCycle(false);
    setTourSeconds(0);
    setIsTourRunning(true);
  };
  const handleExitTour = () => {
    setIsTourRunning(false);
    setTourSeconds(0);
  };
  const handleGoToSlide = (index) => {
    setTourSeconds(Math.max(0, Math.min(SLIDES.length - 1, index)) * SLIDE_SECONDS);
  };

  // ── Keys ──
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        setShowTutorialModal(false);
        setIsTourRunning(false);
        setShowTeamModal(false);
        setSidebarOpen(false);
        return;
      }
      if (key === '?' || key === 'h') {
        setShowTutorialModal((previous) => !previous);
        setShowTutorialInvite(false);
        return;
      }
      // A view chosen with a key goes the same way as one chosen with the mouse: it also closes the
      // hull and lets the camera go from the pod.
      const viewOfKey = { 1: 'wide', 2: 'buoy', 3: 'lid', 4: 'electronics', 5: 'keel', 6: 'ctd', 7: 'seal' }[key];
      if (viewOfKey && !event.ctrlKey && !event.metaKey && !event.altKey && !isTourRunning) handleCameraChange(viewOfKey);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTourRunning]);

  // ── Hooks for the test scripts (scripts/review.mjs, scripts/smoke.mjs) ──
  useEffect(() => {
    window.__debug = {
      ...(window.__debug || {}),
      setView: (name) => handleCameraChange(VIEW_NAMES[String(name).toLowerCase()] || name),
      setSeason: (name) => {
        if (SEASONS.includes(String(name).toLowerCase())) setActiveSeason(String(name).toLowerCase());
      },
      setArea: (name) => setActiveRegionId(String(name).toLowerCase().startsWith('bharati') ? 'bharati_station' : 'prydz_bay_miz'),
      setQuality: (tier) => {
        if (['low', 'medium', 'high'].includes(String(tier).toLowerCase())) setQuality(String(tier).toLowerCase());
      },
      setToneMapping: (name) => {
        if (['aces', 'agx'].includes(String(name).toLowerCase())) setVfxSettings((previous) => ({ ...previous, toneMapping: String(name).toLowerCase() }));
      },
      freezeTime: (freeze = true, at = 10.0) => window.__debugVFX?.freezeTime(freeze, at),
      cast: startCast,
      openHull: (open = true) => {
        setExplodedView(open);
        setCameraPreset(open ? 'opened' : 'buoy');
      },
      getSceneInfo: () => sceneInfoRef.current,
    };
    if (urlParams?.get('freeze') === 'true' || urlParams?.get('freeze') === '1') {
      setTimeout(() => window.__debug?.freezeTime(true, 10.0), 50);
    }
  }, []);
  useEffect(() => {
    window.__debug.getPod = () => ({ lineOut, castPhase, podState });
  }, [lineOut, castPhase, podState]);

  return (
    <div className="app-container">
      <VFXScene
        currentDepth={lineOut}
        cameraPreset={cameraPreset}
        explodedView={explodedView}
        vfxSettings={vfxSettings}
        activeRegion={activeRegion}
        seaControls={activeWeather}
        season={activeSeason}
        onSealBreachUpdate={setSealBreachData}
        onSceneChange={setSceneInfo}
        isFollowingCTD={isFollowingCTD}
        onDisengageCTD={() => setIsFollowingCTD(false)}
        isTourRunning={isTourRunning}
      />

      <div className="hud-overlay">
        {!isTourRunning && (
          <TopBar
            sceneInfo={sceneInfo}
            activeRegion={activeRegion}
            regionsList={Object.values(POLAR_REGIONS)}
            onSelectRegion={setActiveRegionId}
            sidebarOpen={sidebarOpen}
            onToggleSidebar={handleToggleSidebar}
            onStartTour={handleStartTour}
            activeSeason={activeSeason}
            onChangeSeason={setActiveSeason}
            isAutoSeasonCycle={isAutoSeasonCycle}
            onToggleAutoSeason={() => setIsAutoSeasonCycle((previous) => !previous)}
            onOpenTeamDetails={handleOpenTeamModal}
            qualityTier={vfxSettings.quality || 'high'}
            onToggleQuality={() => {
              const tiers = ['high', 'medium', 'low'];
              setQuality(tiers[(tiers.indexOf(vfxSettings.quality || 'high') + 1) % tiers.length]);
            }}
          />
        )}

        {isTourRunning && (
          <TourPresentationOverlay
            tourSeconds={tourSeconds}
            onExitTour={handleExitTour}
            activeRegion={activeRegion}
            sceneLine={sceneInfo?.line || ''}
            onGoToSlide={handleGoToSlide}
          />
        )}

        {showTutorialInvite && !showTutorialModal && !isTourRunning && (
          <div className="tutorial-invite-pill glass-panel">
            <div className="invite-text-block">
              <Sparkles size={14} />
              <span>First time here?</span>
            </div>
            <div className="invite-btn-group">
              <button
                type="button"
                className="invite-start-btn"
                onClick={() => {
                  setShowTutorialModal(true);
                  setShowTutorialInvite(false);
                }}
              >
                A short guide
              </button>
              <button
                type="button"
                className="invite-close-btn"
                onClick={() => {
                  setShowTutorialInvite(false);
                  try {
                    localStorage.setItem('dhruva_setu_onboarded_v2', 'true');
                  } catch {
                    // Not kept: the invitation comes again next time.
                  }
                }}
                title="No, thank you"
                aria-label="No, thank you"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        <UnifiedControlDeck
          lineOut={lineOut}
          podState={podState}
          season={activeSeason}
          sceneInfo={sceneInfo}
          onCast={startCast}
          cameraPreset={cameraPreset}
          onChangeCamera={handleCameraChange}
          explodedView={explodedView}
          onToggleExploded={(open) => {
            // The hull opens where it floats; it is best seen from above the lid.
            setExplodedView(open);
            setCameraPreset(open ? 'opened' : 'buoy');
            setIsFollowingCTD(false);
          }}
          sealBreachData={sealBreachData}
          isFollowingCTD={isFollowingCTD}
          onDisengageCTD={() => setIsFollowingCTD(false)}
          onEngageCTD={() => {
            setCameraPreset('ctd');
            setIsFollowingCTD(true);
          }}
          isTourRunning={isTourRunning}
        />

        {sidebarOpen && (
          <>
            <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
            <aside className="sidebar-drawer glass-panel" aria-label="Settings">
              <div className="drawer-header-row">
                <div className="drawer-title">
                  <Sliders size={16} />
                  <span>Settings</span>
                </div>
                <button type="button" className="drawer-close-btn" onClick={() => setSidebarOpen(false)} aria-label="Close the settings">
                  <X size={18} />
                </button>
              </div>

              <div className="sidebar-section">
                <h4 className="sidebar-section-title">The sea in the picture</h4>

                <div className="sidebar-slider-item">
                  <div className="sidebar-slider-header">
                    <span>Height of the waves</span>
                    <span className="mono-readout">× {activeWeather.waveHeightScale.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="2.5"
                    step="0.05"
                    value={activeWeather.waveHeightScale}
                    onChange={(event) => updateActiveWeather('waveHeightScale', parseFloat(event.target.value))}
                    className="sidebar-slider"
                    aria-label="Height of the waves"
                  />
                </div>

                <div className="sidebar-slider-item">
                  <div className="sidebar-slider-header">
                    <span>Foam on the crests</span>
                    <span className="mono-readout">{(activeWeather.foamIntensity * 100).toFixed(0)} %</span>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="2.0"
                    step="0.05"
                    value={activeWeather.foamIntensity}
                    onChange={(event) => updateActiveWeather('foamIntensity', parseFloat(event.target.value))}
                    className="sidebar-slider"
                    aria-label="Foam on the crests"
                  />
                </div>

                <div className="sidebar-slider-item">
                  <div className="sidebar-slider-header">
                    <span>Ice in the picture</span>
                    <span className="mono-readout">{(activeWeather.iceFloeDensity * 100).toFixed(0)} %</span>
                  </div>
                  <input
                    type="range"
                    min="0.0"
                    max="1.0"
                    step="0.05"
                    value={activeWeather.iceFloeDensity}
                    onChange={(event) => updateActiveWeather('iceFloeDensity', parseFloat(event.target.value))}
                    className="sidebar-slider"
                    aria-label="Ice in the picture"
                  />
                </div>
                <p className="sidebar-default-desc">
                  These three change the picture only. The state of the buoy follows the scene of the visit and its season.
                </p>
              </div>

              <div className="sidebar-section">
                <h4 className="sidebar-section-title">The picture</h4>

                <div className="sidebar-slider-item">
                  <div className="sidebar-slider-header">
                    <span>Quality</span>
                    <span className="mono-readout">{vfxSettings.quality || 'high'}</span>
                  </div>
                  <div className="sidebar-choice-row">
                    {['low', 'medium', 'high'].map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        className={`sidebar-choice ${(vfxSettings.quality || 'high') === tier ? 'is-current' : ''}`}
                        aria-pressed={(vfxSettings.quality || 'high') === tier}
                        onClick={() => setQuality(tier)}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sidebar-slider-item">
                  <div className="sidebar-slider-header">
                    <span>Tone of the colours</span>
                    <span className="mono-readout">{vfxSettings.toneMapping === 'agx' ? 'AgX' : 'ACES'}</span>
                  </div>
                  <div className="sidebar-choice-row">
                    {[['aces', 'Filmic (ACES)'], ['agx', 'Soft (AgX)']].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`sidebar-choice ${(vfxSettings.toneMapping || 'aces') === id ? 'is-current' : ''}`}
                        aria-pressed={(vfxSettings.toneMapping || 'aces') === id}
                        onClick={() => setVfxSettings((previous) => ({ ...previous, toneMapping: id }))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="sidebar-toggle-row">
                  <span>Dark corners and film grain</span>
                  <input
                    type="checkbox"
                    checked={vfxSettings.vignette !== false}
                    onChange={() => setVfxSettings((previous) => ({ ...previous, vignette: !(previous.vignette !== false) }))}
                  />
                </label>
              </div>

              <div className="sidebar-section">
                <h4 className="sidebar-section-title">Help</h4>
                <div className="sidebar-default-box">
                  <p className="sidebar-default-desc">Six things to try, one at a time. Key H opens it as well.</p>
                  <button
                    type="button"
                    className="sidebar-action-btn"
                    onClick={() => {
                      setSidebarOpen(false);
                      setShowTutorialModal(true);
                    }}
                  >
                    <HelpCircle size={14} />
                    <span>Open the short guide</span>
                  </button>
                </div>
              </div>

              <div className="sidebar-section">
                <h4 className="sidebar-section-title">Start again</h4>
                <div className="sidebar-default-box">
                  <p className="sidebar-default-desc">Puts the sliders of the sea and the tone of the picture back as they were.</p>
                  <button type="button" className="reset-defaults-btn" onClick={handleResetDefaults}>
                    <RotateCcw size={14} />
                    <span>Restore the settings</span>
                  </button>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {showTeamModal && <TeamDetailsModal isOpen={showTeamModal} onClose={() => setShowTeamModal(false)} />}

      <OnboardingTutorial
        isOpen={showTutorialModal && !isTourRunning}
        onClose={() => setShowTutorialModal(false)}
        onChangeCamera={handleCameraChange}
        onChangeSeason={setActiveSeason}
        onCast={startCast}
        sceneInfo={sceneInfo}
        onStartSlideshow={handleStartTour}
      />
    </div>
  );
}
