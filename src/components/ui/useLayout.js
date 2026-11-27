import { createContext, useContext, useEffect, useState } from 'react';

/**
 * Which arrangement of the interface suits the screen.
 *
 *   desk    a wide window with a mouse: one strip at the top, one at the bottom
 *   tablet  a tablet held either way: the same strips, built for a finger, the bottom one in two rows
 *   phone   a phone held upright: both strips in two rows, panels come up from the bottom edge
 *   short   a phone on its side: single strips of the least height, panels at the side
 *
 * The stylesheet reads the same answer from `data-layout` on the root element, so a rule and a
 * component can never disagree about which arrangement is on the screen.
 */
export function layoutOf(width, height, coarse) {
  if (height <= 500 && width > height) return 'short';
  if (width < 700) return 'phone';
  if (coarse && width < 1180) return 'tablet';
  return 'desk';
}

function read() {
  if (typeof window === 'undefined') return { layout: 'desk', touch: false };
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return { layout: layoutOf(window.innerWidth, window.innerHeight, coarse), touch: coarse };
}

export const LayoutContext = createContext({ layout: 'desk', touch: false });

/** The arrangement on the screen and whether a finger is the pointer. */
export const useLayout = () => useContext(LayoutContext);

/** For the root of the application: follows the size of the window and the kind of pointer. */
export function useLayoutState() {
  const [state, setState] = useState(read);
  useEffect(() => {
    const update = () => {
      setState((previous) => {
        const next = read();
        return next.layout === previous.layout && next.touch === previous.touch ? previous : next;
      });
    };
    const pointer = window.matchMedia('(pointer: coarse)');
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    pointer.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      pointer.removeEventListener?.('change', update);
    };
  }, []);
  return state;
}
