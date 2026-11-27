/**
 * The top ten metres of the sea, as the pod would find them. Simulated.
 *
 * Near the ice edge the surface layer is close to its freezing point all year. In summer the melting
 * ice lays a fresher and slightly warmer layer on top; autumn storms and winter freezing mix it away,
 * and the brine that new ice leaves behind makes the water saltier. The figures are typical of that
 * pattern; they are not measurements of this place.
 */
const LAYERS = {
  //        temperature °C at 0 m and 10 m, salinity at 0 m and 10 m
  summer: { top: [-0.9, 33.2], deep: [-1.5, 33.9] },
  autumn: { top: [-1.75, 33.9], deep: [-1.78, 34.0] },
  winter: { top: [-1.86, 34.2], deep: [-1.86, 34.2] },
  spring: { top: [-1.7, 33.9], deep: [-1.8, 34.1] },
};

/** Freezing point of seawater at the surface, for a practical salinity (UNESCO 1983). */
export function freezingPoint(salinity) {
  return -0.0575 * salinity + 0.001710523 * salinity ** 1.5 - 0.0002154996 * salinity * salinity;
}

/** Temperature and salinity at a depth in metres, for a season. */
export function surfaceLayer(season, depthMetres) {
  const layer = LAYERS[season] || LAYERS.summer;
  // Most of the change sits in the upper few metres.
  const share = 1 - Math.exp(-Math.max(0, depthMetres) / 3.5);
  const reach = 1 - Math.exp(-10 / 3.5);
  const mix = Math.min(1, share / reach);
  return {
    temperature: layer.top[0] + (layer.deep[0] - layer.top[0]) * mix,
    salinity: layer.top[1] + (layer.deep[1] - layer.top[1]) * mix,
  };
}
