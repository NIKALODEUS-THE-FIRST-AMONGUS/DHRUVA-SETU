/**
 * The scale of the scene.
 *
 * Everything is drawn at one scale, set by the hull: 128 mm to the unit, so the Ø320 mm ice belt has
 * a radius of 1.25 units and one metre is 7.8125 units. Depth is not compressed: the pod at 40 m is
 * 312 units below the buoy, and the lens follows it down.
 */
export const UNITS_PER_METRE = 7.8125;

/** The sea floor of the scene, below the deepest cast (200 m). */
export const SEABED_DEPTH_M = 220;
export const SEABED_Y = -SEABED_DEPTH_M * UNITS_PER_METRE;

export const metresToUnits = (metres) => metres * UNITS_PER_METRE;
export const unitsToMetres = (units) => units / UNITS_PER_METRE;
