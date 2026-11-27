import React from 'react';
import { X } from 'lucide-react';
import { getPartById } from '../../constants/partsRegistry';

/**
 * What the visitor learns about a part of the buoy.
 *
 *   - a name tag beside the pointer while it rests on a part;
 *   - for the part that was picked: one card (what it is, how far it has come, the figures of the
 *     project file, the parts it goes with), and thin lines from the part to those parts.
 *
 * The words and figures come from constants/partsRegistry.js. This component only lays them out.
 */
export default function PartInspector({
  selectedPartId,
  hoveredPart, // { id, name, group, screenX, screenY }
  onSelectPart,
  onDeselectPart,
  connectedPartPositions = [], // { id, name, x, y, targetX, targetY }
}) {
  const part = getPartById(selectedPartId);
  const neighbours = part ? part.connectsTo.map(getPartById).filter(Boolean) : [];

  return (
    <div className="pi">
      {part && connectedPartPositions.length > 0 && (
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

      {!part && hoveredPart && hoveredPart.screenX != null && (
        <div className="pi-tag" style={{ left: hoveredPart.screenX, top: hoveredPart.screenY }}>
          <span className="pi-tag-group">{hoveredPart.group}</span>
          <span className="pi-tag-name">{hoveredPart.name}</span>
          <span className="pi-tag-hint">Click to read about it</span>
        </div>
      )}

      {part && (
        <aside className="pi-card" role="dialog" aria-label={part.name}>
          <header className="pi-head">
            <div>
              <span className="pi-group">{part.group}</span>
              <h3 className="pi-name">{part.name}</h3>
            </div>
            <button type="button" className="pi-close" onClick={onDeselectPart} aria-label="Close" title="Close (Esc)">
              <X size={16} />
            </button>
          </header>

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
                  <button key={neighbour.id} type="button" className="pi-link" onClick={() => onSelectPart(neighbour.id)}>
                    {neighbour.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <footer className="pi-foot">
            <span>{part.source}</span>
            <span>
              <kbd>Esc</kbd> closes
            </span>
          </footer>
        </aside>
      )}
    </div>
  );
}
