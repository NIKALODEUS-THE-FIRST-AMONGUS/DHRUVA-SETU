import React from 'react';
import { m, useDragControls } from 'framer-motion';

/**
 * The movement of the interface, in one place. Everything that appears, leaves or answers a press
 * does it with one of these, so that the whole page moves in the same way.
 */

// A panel settling into place: quick, with no bounce to speak of.
export const SPRING = { type: 'spring', stiffness: 460, damping: 40, mass: 0.9 };
// The marker of the current view sliding along the strip.
export const GLIDE = { type: 'spring', stiffness: 520, damping: 42, mass: 0.8 };
// Small things: a menu, a tag, a change of words.
export const QUICK = { duration: 0.16, ease: [0.2, 0.7, 0.3, 1] };

/** What a button does under a finger or a mouse button. Spread it on an `m.button`. */
export const press = { whileTap: { scale: 0.95 }, transition: QUICK };

/** A menu that drops from the strip above it. */
export const dropDown = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98 },
  transition: QUICK,
};

/** A panel that comes in from the right edge. */
export const fromRight = {
  initial: { opacity: 0, x: 28 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 20 },
  transition: SPRING,
};

/** A card that rises a little as it appears. */
export const rise = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 10 },
  transition: SPRING,
};

/** The dark veil behind a panel that asks for attention. */
export const veil = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.18 },
};

/**
 * A panel that comes up from the bottom edge of a phone and can be pulled down again.
 *
 * Only the grip and the head start the pull, so that the body can be scrolled with the same finger.
 * `head` is drawn inside the part that can be pulled.
 */
export const Sheet = React.forwardRef(function Sheet({ className = '', label, onClose, head = null, children, ...rest }, ref) {
  const controls = useDragControls();
  return (
    <m.aside
      ref={ref}
      className={`sheet ${className}`}
      role="dialog"
      aria-label={label}
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={SPRING}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.8 }}
      onDragEnd={(event, info) => {
        if (info.offset.y > 80 || info.velocity.y > 520) onClose();
      }}
      {...rest}
    >
      <div className="sheet-pull" onPointerDown={(event) => controls.start(event)}>
        <span className="sheet-grip" aria-hidden="true" />
        {head}
      </div>
      <div className="sheet-body">{children}</div>
    </m.aside>
  );
});
