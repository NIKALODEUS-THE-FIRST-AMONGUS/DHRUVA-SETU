/**
 * The scale of the scene.
 *
 * Everything is drawn at one scale, set by the hull: 128 mm to the unit, so the Ø320 mm ice belt has
 * a radius of 1.25 units and one metre is 7.8125 units. Depth is not compressed: the pod at the
 * bottom of a cast is 78 units below the buoy, and the lens follows it down.
 */
export const UNITS_PER_METRE = 7.8125;

export const metresToUnits = (metres) => metres * UNITS_PER_METRE;
export const unitsToMetres = (units) => units / UNITS_PER_METRE;
