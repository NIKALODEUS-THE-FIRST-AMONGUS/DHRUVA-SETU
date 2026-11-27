// The two places the simulation can be set in. Both are in Prydz Bay, East Antarctica, where India's
// station Bharati stands. `seaPhysics` only shapes the picture: how high the swell runs, how much
// foam and ice there is, how near the icebergs stand. None of it is a measurement.
export const POLAR_REGIONS = {
  prydz_bay_miz: {
    id: 'prydz_bay_miz',
    name: 'Prydz Bay, at the edge of the pack ice',
    shortName: 'PRYDZ BAY',
    coordinates: "68°22'S, 76°45'E",
    basin: 'Southern Ocean, Indian sector',
    description: 'Open water with drifting floes, where the swell of the Southern Ocean meets the pack. About 115 km north of Bharati: too far for the radio of the buoy, which is why its reports are kept short enough for a satellite.',
    seaPhysics: {
      waveHeightMult: 1.25,
      waveSpeedMult: 1.1,
      waveSteepness: 0.22,
      chaosFactor: 0.15,
      foamIntensity: 0.95,
      iceFloeDensity: 0.55,
      icebergDist: 115,
    },
  },

  bharati_station: {
    id: 'bharati_station',
    name: 'Off Bharati station, Larsemann Hills',
    shortName: 'OFF BHARATI',
    coordinates: "69°24'S, 76°11'E",
    basin: 'Coast of Prydz Bay',
    description: 'Sheltered water under the coast, within sight of India’s third Antarctic station. Less swell, more ice, icebergs aground nearby. A shore receiver here could hear the buoy.',
    seaPhysics: {
      waveHeightMult: 0.75,
      waveSpeedMult: 0.85,
      waveSteepness: 0.14,
      chaosFactor: 0.0,
      foamIntensity: 0.55,
      iceFloeDensity: 0.7,
      icebergDist: 85,
    },
  },
};

export const DEFAULT_REGION_ID = 'prydz_bay_miz';
