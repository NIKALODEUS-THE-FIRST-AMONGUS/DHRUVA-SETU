// The winch module W1 and its pod, as the project file gives them (Part 11), and how the picture
// shows a cast. Lengths are metres of line off the drum, counted from the pod stowed in its tube.
export const CONFIG = {
  // Measuring: the probes 44 mm under the keel plate, inside the guard of the ring keel.
  LINE_MEASURING_M: 0.14,
  // A cast: the probes 10 m under the surface.
  LINE_CAST_M: 9.83,
  // The probes of the stowed pod are already this far under the level of the sea, in the dry tube.
  STOWED_PROBE_DEPTH_M: 0.17,
  LINE_ON_DRUM_M: 12,
  // The winch pays out and hauls at 0.044 m/s on an empty drum and 0.067 m/s on a full one.
  WINCH_SPEED_MS: 0.055,
  // A cast at that speed takes three minutes each way. The picture runs it this many times faster,
  // and says so beside the button.
  CAST_TIME_LAPSE: 10,
  // How long the pod stays at the bottom of a cast, in seconds of the picture.
  CAST_DWELL_S: 2.5,
};
