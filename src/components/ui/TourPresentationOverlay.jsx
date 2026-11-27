import React, { useState, useEffect } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Move } from 'lucide-react';
import { SLIDES, SLIDE_SECONDS, TOUR_SECONDS } from '../../constants/slides';
import { useLayout } from './useLayout';
import { press, QUICK, SPRING } from './motion';

// Where the card of a slide may stand on a wide screen, so that it never covers what it speaks of.
const CORNERS = ['is-bottom-left', 'is-bottom-right', 'is-top-right', 'is-top-left'];

const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * The slide show: a strip along the top with the slides to jump to, one card with the words of the
 * slide, and a line at the bottom. The slides themselves are in constants/slides.js.
 *
 * On a wide screen the card moves from corner to corner with the slides. On a phone held upright it
 * lies along the bottom edge, can be folded away to a single line, and a swipe to the left or the
 * right changes the slide.
 */
export default function TourPresentationOverlay({
  tourSeconds,
  onExitTour,
  activeRegion,
  sceneLine = '',
  onGoToSlide
}) {
  const { layout, touch } = useLayout();
  const docked = layout === 'phone';
  const count = SLIDES.length;
  const index = Math.min(count - 1, Math.floor(tourSeconds / SLIDE_SECONDS));
  const slide = SLIDES[index] || SLIDES[0];
  const Icon = slide.icon;
  const number = String(index + 1).padStart(2, '0');
  const total = String(count).padStart(2, '0');

  const [corner, setCorner] = useState(slide.corner ?? 1);
  const [folded, setFolded] = useState(false);
  const [direction, setDirection] = useState(1);

  // Each slide names its corner; the visitor may move the card on from there.
  useEffect(() => {
    setCorner(slide.corner ?? (index * 3 + 1) % 4);
  }, [index]);

  const go = (to) => {
    const next = (to + count) % count;
    setDirection(to >= index ? 1 : -1);
    if (onGoToSlide) onGoToSlide(next);
  };

  const words = (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={slide.id}
        className="ss-words"
        initial={{ opacity: 0, x: 18 * direction }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -18 * direction }}
        transition={QUICK}
      >
        <div className="ss-title-row">
          <div className="ss-icon">
            <Icon size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 className="ss-title">{slide.title}</h2>
            <p className="ss-sub">{slide.subTitle}</p>
          </div>
        </div>
        <p className="ss-text">{slide.desc}</p>
        <ul className="ss-points">
          {slide.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <dl className="ss-metrics">
          {slide.metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </m.div>
    </AnimatePresence>
  );

  return (
    <m.div
      className="ss"
      role="region"
      aria-label="Slide show"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <header className="ss-top">
        <div className="ss-brand">
          <span className="ss-dot" aria-hidden="true" />
          <div className="ss-brand-text">
            <span className="ss-brand-over">SIH 26065 · Team Dhruva_1 · Slide show</span>
            <span className="ss-brand-name">Dhruva Setu: an ocean buoy for polar water</span>
          </div>
        </div>

        <div className="ss-steps">
          <div className="ss-pips">
            {SLIDES.map((entry, at) => (
              <button
                key={entry.id}
                type="button"
                className={`ss-pip ${at === index ? 'is-current' : at < index ? 'is-done' : ''}`}
                aria-current={at === index ? 'step' : undefined}
                onClick={() => go(at)}
                title={`Slide ${at + 1}: ${entry.title}`}
                aria-label={`Slide ${at + 1}: ${entry.title}`}
              >
                {at === index && <m.span layoutId="ss-pip-mark" className="ss-pip-mark" transition={SPRING} />}
                <span>{String(at + 1).padStart(2, '0')}</span>
              </button>
            ))}
          </div>
          <span className="ss-clock">
            {minutes(tourSeconds)} / {minutes(TOUR_SECONDS)}
          </span>
        </div>

        <m.button {...press} type="button" className="ss-end" onClick={onExitTour} aria-label="End the slide show" title="Leave the slide show (Esc)">
          <X size={16} aria-hidden="true" />
          <span>End slides</span>
        </m.button>

        <div className="ss-progress" aria-hidden="true">
          <m.div
            className="ss-progress-fill"
            animate={{ scaleX: Math.min(1, (tourSeconds + 1) / TOUR_SECONDS) }}
            transition={{ duration: 1, ease: 'linear' }}
          />
        </div>
      </header>

      {docked && folded ? (
        <m.div key="folded" className="ss-card is-folded" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={SPRING}>
          <button type="button" className="ss-folded-title" onClick={() => setFolded(false)} aria-label="Show the whole slide">
            <span className="ss-count">{number} / {total}</span>
            <span className="ss-folded-name">{slide.title}</span>
          </button>
          <m.button {...press} type="button" className="ss-round" onClick={() => go(index - 1)} aria-label="Previous slide">
            <ChevronLeft size={18} />
          </m.button>
          <m.button {...press} type="button" className="ss-round" onClick={() => go(index + 1)} aria-label="Next slide">
            <ChevronRight size={18} />
          </m.button>
          <m.button {...press} type="button" className="ss-round is-accent" onClick={() => setFolded(false)} aria-label="Show the whole slide">
            <ChevronUp size={18} />
          </m.button>
        </m.div>
      ) : (
        <m.article
          key="card"
          className={`ss-card ${docked ? 'is-docked' : CORNERS[corner % CORNERS.length]}`}
          layout={docked ? false : 'position'}
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={SPRING}
          drag={docked ? 'x' : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.18}
          dragSnapToOrigin
          onDragEnd={(event, info) => {
            if (Math.abs(info.offset.x) > 60 || Math.abs(info.velocity.x) > 500) go(index + (info.offset.x < 0 ? 1 : -1));
          }}
        >
          <div className="ss-card-head">
            <span className="ss-tag">{slide.tag}</span>
            <span className="ss-count">{number} / {total}</span>
            {docked ? (
              <m.button {...press} type="button" className="ss-small ss-fold" onClick={() => setFolded(true)} aria-label="Fold the slide away to see the picture">
                <ChevronDown size={15} aria-hidden="true" />
                <span>Fold</span>
              </m.button>
            ) : (
              <m.button {...press} type="button" className="ss-small" onClick={() => setCorner((previous) => (previous + 1) % CORNERS.length)} title="Move the slide to another corner">
                <Move size={13} aria-hidden="true" />
                <span>Move</span>
              </m.button>
            )}
          </div>

          <div className="ss-scroll">{words}</div>

          <div className="ss-nav">
            <m.button {...press} type="button" className="ss-nav-btn" onClick={() => go(index - 1)} title="Previous slide">
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Back</span>
            </m.button>
            <span className="ss-count">{number} / {total}</span>
            <m.button {...press} type="button" className="ss-nav-btn is-next" onClick={() => go(index + 1)} title="Next slide">
              <span>Next</span>
              <ChevronRight size={16} aria-hidden="true" />
            </m.button>
          </div>
        </m.article>
      )}

      <footer className="ss-bottom">
        <span className="ss-bottom-place">
          Place: <strong>{activeRegion?.shortName || 'PRYDZ BAY'}</strong>
        </span>
        <span className="ss-bottom-scene">
          Scene, simulated: <strong>{sceneLine}</strong>
        </span>
        <span className="ss-bottom-note">
          Designed, not yet built: every figure is a design value{touch ? '' : ' · Esc ends the slides'}
        </span>
      </footer>
    </m.div>
  );
}
