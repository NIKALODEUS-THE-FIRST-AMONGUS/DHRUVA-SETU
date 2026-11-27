import React from 'react';
import { m } from 'framer-motion';
import { X, PenTool, CloudSun, Hammer, ExternalLink } from 'lucide-react';
import { useLayout } from './useLayout';
import { press, veil, rise, Sheet } from './motion';

/**
 * What this simulation is, in plain words: what is drawn from the design, what is made up, what does
 * not exist yet, and who made it. A card in the middle of the screen; on a phone held upright, a
 * panel that comes up from the bottom edge.
 */
export default function TeamDetailsModal({ onClose }) {
  const { layout } = useLayout();
  const asSheet = layout === 'phone';

  const head = (
    <header className="about-head">
      <div>
        <span className="about-eyebrow">Smart India Hackathon 2026 · problem statement 26065</span>
        <h2 className="about-title">Dhruva Setu</h2>
        <p className="about-sub">A low-cost ocean buoy for polar water, by Team Dhruva_1</p>
      </div>
      <m.button {...press} type="button" className="about-close" onClick={onClose} aria-label="Close" title="Close (Esc)">
        <X size={18} />
      </m.button>
    </header>
  );

  const body = (
    <>
      <div className="about-body">
        <p className="about-lead">
          This is a picture of a design, not of a product. It shows our buoy at its true proportions in the kind of
          sea it is meant for, so that the design can be looked at from every side before anything is built.
        </p>

        <div className="about-rows">
          <div className="about-row">
            <PenTool size={16} aria-hidden="true" />
            <div>
              <h3>Drawn from the design</h3>
              <p>
                Hull DHRUVA-H2.3, winch W1 and the carrier board are the print files and the board file of our own CAD,
                part for part. The figures on the cards are those of our project file.
              </p>
            </div>
          </div>
          <div className="about-row">
            <CloudSun size={16} aria-hidden="true" />
            <div>
              <h3>Simulated</h3>
              <p>
                The weather, the sea, the ice, the drift and the seals, and every reading on the two strips. Each visit
                draws a new scene; none of it is a measurement.
              </p>
            </div>
          </div>
          <div className="about-row">
            <Hammer size={16} aria-hidden="true" />
            <div>
              <h3>Not built yet</h3>
              <p>
                No hardware exists. What we build first is the simpler hull H3 with fixed probes and no moving parts;
                the winch and the pod shown here are an optional module, and the tag on a seal is an idea.
              </p>
            </div>
          </div>
        </div>

        <a className="about-link" href="https://dhruvasetu.bikerpork.workers.dev" target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden="true" />
          <span>The website that will show the buoy’s reports. It runs today, on simulated data.</span>
        </a>
      </div>

      <footer className="about-foot">
        <span>Team Dhruva_1 · ID 174115</span>
        <m.button {...press} type="button" className="about-done" onClick={onClose}>
          Close
        </m.button>
      </footer>
    </>
  );

  return (
    <m.div className="modal-overlay" onClick={onClose} {...veil}>
      {asSheet ? (
        <Sheet className="about-card" label="About this simulation" onClose={onClose} head={head} onClick={(event) => event.stopPropagation()} aria-modal="true">
          {body}
        </Sheet>
      ) : (
        <m.div
          className="about-card"
          role="dialog"
          aria-modal="true"
          aria-label="About this simulation"
          onClick={(event) => event.stopPropagation()}
          {...rise}
        >
          {head}
          {body}
        </m.div>
      )}
    </m.div>
  );
}
