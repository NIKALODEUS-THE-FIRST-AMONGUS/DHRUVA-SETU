import React, { useEffect, useRef } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { getPartById } from '../../constants/partsRegistry';
import { useLayout } from './useLayout';
import { press, fromRight, QUICK, Sheet } from './motion';

/**
 * What the visitor learns about a part of the buoy.
 *
 *   - a name tag beside the pointer while it rests on a part (a mouse only: a finger does not hover);
 *   - for the part that was picked: one card (what it is, how far it has come, the figures of the
 *     project file, the parts it goes with), and thin lines from the part to those parts.
 *
 * The card stands at the right edge. On a phone held upright it comes up from the bottom edge and
 * can be pulled down again. Either way it tells the scene how much of the frame it covers
 * (`onCover`), so that the lens can keep the part in what is left.
 *
 * The words and figures come from constants/partsRegistry.js. This component only lays them out.
 */
export default function PartInspector({
  selectedPartId,
  hoveredPart, // { id, name, group, screenX, screenY }
  onSelectPart,
  onDeselectPart,
  connectedPartPositions = [], // { id, name, x, y, targetX, targetY }
  onCover,
}) {
  const { layout, touch } = useLayout();
  const asSheet = layout === 'phone';
  const part = getPartById(selectedPartId);
  const neighbours = part ? part.connectsTo.map(getPartById).filter(Boolean) : [];
  const cardRef = useRef(null);
  const onCoverRef = useRef(onCover);
  onCoverRef.current = onCover;

  // How much of the frame the card takes, kept up to date while its words change.
  useEffect(() => {
    const report = onCoverRef.current;
    if (!part || !report) return undefined;
    const card = cardRef.current;
    if (!card) return undefined;
    const measure = () => {
      const frame = card.offsetParent || card.parentElement;
      if (!frame) return;
      if (asSheet) onCoverRef.current?.({ right: 0, bottom: card.offsetHeight });
      else onCoverRef.current?.({ right: frame.clientWidth - card.offsetLeft, bottom: 0 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => {
      observer.disconnect();
      onCoverRef.current?.(null);
    };
  }, [part ? part.id : null, asSheet]);

  const body = part && (
    <m.div key={part.id} className="pi-words" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={QUICK}>
      <p className="pi-status">{part.status}</p>
      <p className="pi-role">{part.role}</p>

      <dl className="pi-facts">
        {part.facts.map(([label, value]) => (
          <div key={label} className="pi-fact">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {neighbours.length > 0 && (
        <div className="pi-links">
          <span className="pi-links-label">Goes with</span>
          <div className="pi-links-row">
            {neighbours.map((neighbour) => (
              <m.button {...press} key={neighbour.id} type="button" className="pi-link" onClick={() => onSelectPart(neighbour.id)}>
                {neighbour.name}
              </m.button>
            ))}
          </div>
        </div>
      )}

      <footer className="pi-foot">
        <span>{part.source}</span>
        {!touch && (
          <span>
            <kbd>Esc</kbd> closes
          </span>
        )}
      </footer>
    </m.div>
  );

  const head = part && (
    <header className="pi-head">
      <div>
        <span className="pi-group">{part.group}</span>
        <h3 className="pi-name">{part.name}</h3>
      </div>
      <m.button {...press} type="button" className="pi-close" onClick={onDeselectPart} aria-label="Close" title="Close (Esc)">
        <X size={18} />
      </m.button>
    </header>
  );

  return (
    <div className="pi">
      {part && !asSheet && connectedPartPositions.length > 0 && (
        <svg className="pi-lines" aria-hidden="true">
          {connectedPartPositions.map((node) => (
            <g key={node.id}>
              <line x1={node.targetX} y1={node.targetY} x2={node.x} y2={node.y} />
              <circle cx={node.x} cy={node.y} r="3.5" />
              <text x={node.x + 9} y={node.y + 4}>{node.name}</text>
            </g>
          ))}
        </svg>
      )}

      <AnimatePresence>
        {!part && !touch && hoveredPart && hoveredPart.screenX != null && (
          <m.div
            key="tag"
            className="pi-tag"
            style={{ left: hoveredPart.screenX, top: hoveredPart.screenY }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          >
            <span className="pi-tag-group">{hoveredPart.group}</span>
            <span className="pi-tag-name">{hoveredPart.name}</span>
            <span className="pi-tag-hint">Click to read about it</span>
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {part && asSheet && (
          <Sheet key="sheet" ref={cardRef} className="pi-card" label={part.name} onClose={onDeselectPart} head={head}>
            {body}
          </Sheet>
        )}
        {part && !asSheet && (
          <m.aside key="card" ref={cardRef} className="pi-card" role="dialog" aria-label={part.name} {...fromRight}>
            {head}
            {body}
          </m.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
