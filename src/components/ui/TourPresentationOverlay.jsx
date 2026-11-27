import React, { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Move } from 'lucide-react';
import { SLIDES, SLIDE_SECONDS, TOUR_SECONDS } from '../../constants/slides';

/**
 * The slide show: a strip along the top with the slides to jump to, one card with the words of the
 * slide, moved from corner to corner so that it never covers what it speaks of, and a line at the
 * bottom. The slides themselves are in constants/slides.js.
 */
export default function TourPresentationOverlay({
  tourSeconds,
  onExitTour,
  activeRegion,
  sceneLine = '',
  onGoToSlide
}) {
  const slides = SLIDES;
  const totalSeconds = TOUR_SECONDS;
  const progressPercent = Math.min(100, (tourSeconds / totalSeconds) * 100);
  const currentSlideIndex = Math.min(slides.length - 1, Math.floor(tourSeconds / SLIDE_SECONDS));
  const currentSlide = slides[currentSlideIndex] || slides[0];
  const Icon = currentSlide.icon;
  const slideCount = String(slides.length).padStart(2, '0');
  const slideNumber = String(currentSlideIndex + 1).padStart(2, '0');

  // Problem 3: Dynamic 4-corner positions with slight coordinates randomization to never block 3D center
  const [cornerIndex, setCornerIndex] = useState(0);
  const [isMobileMinimized, setIsMobileMinimized] = useState(false);
  const [touchStartX, setTouchStartX] = useState(null);
  const [touchStartY, setTouchStartY] = useState(null);

  const handleTouchStart = (e) => {
    if (e.touches && e.touches[0]) {
      setTouchStartX(e.touches[0].clientX);
      setTouchStartY(e.touches[0].clientY);
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartX === null || touchStartY === null || !e.changedTouches || !e.changedTouches[0]) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    // Dominant horizontal swipe > 40px
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
      if (dx < 0) {
        handleNextSlide();
      } else {
        handlePrevSlide();
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };

  // Auto-cycle corner when slide changes to keep 3D simulation visible
  useEffect(() => {
    // 4 corners: 0: Bottom-Left, 1: Bottom-Right, 2: Top-Right, 3: Top-Left
    setCornerIndex(currentSlide.corner ?? (currentSlideIndex * 3 + 1) % 4);
  }, [currentSlideIndex]);

  const cornerStyles = [
    { bottom: '86px', left: '32px' },                           // Bottom-Left
    { bottom: '86px', right: '32px', left: 'auto' },             // Bottom-Right
    { top: '88px', right: '32px', bottom: 'auto', left: 'auto' }, // Top-Right
    { top: '88px', left: '32px', bottom: 'auto' }               // Top-Left
  ];

  const activeCornerStyle = cornerStyles[cornerIndex % cornerStyles.length];

  const handleNextSlide = () => {
    const nextIdx = (currentSlideIndex + 1) % slides.length;
    if (onGoToSlide) onGoToSlide(nextIdx);
  };

  const handlePrevSlide = () => {
    const prevIdx = (currentSlideIndex - 1 + slides.length) % slides.length;
    if (onGoToSlide) onGoToSlide(prevIdx);
  };

  const handleCycleCorner = () => {
    setCornerIndex(prev => (prev + 1) % 4);
  };

  const formatMinutes = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="tour-presentation-hud oswald-modal" role="region" aria-label="Slide show">
      {/* Cinematic Top Letterbox Bar */}
      <div className="tour-cinematic-header">
        <div className="tour-header-left">
          <div className="tour-live-dot pulse-anim" />
          <div className="tour-header-titles">
            <span className="tour-title-super oswald-badge">SIH 26065 · Team Dhruva_1 · Slide show</span>
            <span className="tour-title-main oswald-bold">Dhruva Setu: an ocean buoy for polar water</span>
          </div>
        </div>

        {/* Horizontal Timeline Pips */}
        <div className="tour-header-center">
          <div className="tour-slide-timeline-row">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                className={`timeline-step-pip ${idx === currentSlideIndex ? 'active' : (idx < currentSlideIndex ? 'completed' : '')}`}
                onClick={() => onGoToSlide && onGoToSlide(idx)}
                title={`Slide ${idx + 1}: ${s.title}`}
              >
                <span className="step-num number-bebas">{String(idx + 1).padStart(2, '0')}</span>
              </button>
            ))}
          </div>
          <div className="tour-clock-badge number-bebas">
            {formatMinutes(tourSeconds)} / {formatMinutes(totalSeconds)}
          </div>
        </div>

        <div className="tour-header-right">
          <button
            type="button"
            className="tour-exit-btn oswald-bold"
            onClick={onExitTour}
            title="Leave the slide show (Esc)"
          >
            <X size={15} />
            <span>End slides</span>
          </button>
        </div>
      </div>

      {/* Progress Track Ribbon */}
      <div className="tour-progress-track">
        <div
          className="tour-progress-fill"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Main Presentation Slide Card (Dynamically Positioned in 4 Corners or Minimized on Mobile) */}
      <div
        className={`tour-slide-card glass-panel dynamic-corner-card ${isMobileMinimized ? 'is-mobile-minimized' : ''}`}
        style={isMobileMinimized ? undefined : activeCornerStyle}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {isMobileMinimized ? (
          /* Sleek Minimized Bottom Bar for Mobile: 100% 3D Viewability */
          <div className="tour-minimized-bar" onClick={() => setIsMobileMinimized(false)}>
            <div className="tour-min-info">
              <span className="slide-counter-badge number-bebas">{slideNumber}/{slideCount}</span>
              <span className="tour-min-title oswald-bold">{currentSlide.title}</span>
            </div>
            <div className="tour-min-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="tour-min-nav-btn"
                onClick={handlePrevSlide}
                title="Previous Slide"
                aria-label="Previous Slide"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="tour-min-nav-btn"
                onClick={handleNextSlide}
                title="Next Slide"
                aria-label="Next Slide"
              >
                <ChevronRight size={16} />
              </button>
              <button
                type="button"
                className="tour-min-expand-btn oswald-bold"
                onClick={() => setIsMobileMinimized(false)}
                title="Show the whole slide"
                aria-label="Show the whole slide"
              >
                <ChevronUp size={15} />
                <span>Open</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="tour-card-header">
              <div className="tour-slide-badge-row">
                <span className="slide-phase-badge oswald-badge">{currentSlide.tag}</span>
                <span className="slide-counter-badge number-bebas">{slideNumber} / {slideCount}</span>

                {/* Mobile Peek/Minimize Toggle Button */}
                <button
                  type="button"
                  className="slide-peek-btn oswald-bold"
                  onClick={() => setIsMobileMinimized(true)}
                  title="Fold the slide away to see the picture"
                  aria-label="Fold the slide away to see the picture"
                >
                  <ChevronDown size={14} />
                  <span>Fold</span>
                </button>

                <button
                  type="button"
                  className="slide-reposition-btn oswald-bold"
                  onClick={handleCycleCorner}
                  title="Move the slide to another corner"
                >
                  <Move size={12} />
                  <span>Move</span>
                </button>
              </div>

              <div className="tour-slide-title-group">
                <div className="slide-icon-box">
                  <Icon size={24} className="accent-cyan" />
                </div>
                <div>
                  <h2 className="slide-title-text oswald-bold">{currentSlide.title}</h2>
                  <div className="slide-subtitle-text oswald-sub">{currentSlide.subTitle}</div>
                </div>
              </div>
            </div>

            <p className="tour-slide-desc oswald-body">{currentSlide.desc}</p>

            {/* Engineering Highlights */}
            <div className="tour-slide-points">
              {currentSlide.points.map((pt, pIdx) => (
                <div key={pIdx} className="slide-point-item">
                  <span className="point-bullet-dot">◆</span>
                  <span className="point-text oswald-body">{pt}</span>
                </div>
              ))}
            </div>

            {/* Real-time Telemetry Metrics Strip with Bebas Neue for Numbers */}
            <div className="tour-slide-metrics-strip">
              {currentSlide.metrics.map((m, mIdx) => (
                <div key={mIdx} className="slide-metric-item">
                  <span className="metric-label oswald-bold">{m[0]}</span>
                  <span className="metric-val number-bebas">{m[1]}</span>
                </div>
              ))}
            </div>

            {/* Swipe gesture hint on mobile */}
            <div className="tour-mobile-swipe-hint oswald-sub">
              <span>Swipe left or right for the next slide</span>
            </div>

            {/* Next & Previous Slide Buttons with Full Functionality */}
            <div className="slide-nav-controls-row">
              <button
                type="button"
                className="slide-nav-btn prev oswald-bold"
                onClick={handlePrevSlide}
                title="Previous Slide"
              >
                <ChevronLeft size={16} />
                <span>Back</span>
              </button>

              <span className="slide-nav-indicator number-bebas">
                {slideNumber} / {slideCount}
              </span>

              <button
                type="button"
                className="slide-nav-btn next oswald-bold"
                onClick={handleNextSlide}
                title="Next Slide"
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Cinematic Bottom HUD Ribbon */}
      <div className="tour-cinematic-footer">
        <div className="footer-left-status oswald-sub">
          <span>Place: <strong className="accent-cyan oswald-bold">{activeRegion?.shortName || 'PRYDZ BAY'}</strong></span>
          <span>Scene, simulated: <strong className="oswald-bold">{sceneLine}</strong></span>
        </div>
        <div className="footer-right-tip oswald-body">
          Designed, not yet built: every figure is a design value · Esc ends the slides
        </div>
      </div>
    </div>
  );
}
