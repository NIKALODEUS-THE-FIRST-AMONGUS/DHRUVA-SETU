import { Compass, CircleDot, Cpu, Waves, Snowflake, Eye, ClipboardCheck } from 'lucide-react';

/**
 * The slide show: seven slides of twenty seconds.
 *
 * Each slide says where the lens goes and what the scene is set to (`view`, `place`, `season`,
 * `cast`), may name the corner its card stands in (`corner`: 0 lower left, 1 lower right, 2 upper
 * right, 3 upper left), and carries its words. The words follow the project file of the team: what is designed is
 * called designed, what is an idea is called an idea, and nothing is said to be built or measured.
 */
export const SLIDE_SECONDS = 20;

export const SLIDES = [
  {
    id: 'task',
    tag: 'The task',
    title: 'An ocean buoy for polar water',
    subTitle: 'Smart India Hackathon 2026 · problem 26065',
    icon: Compass,
    view: 'wide',
    place: 'prydz_bay_miz',
    season: 'summer',
    desc: 'The problem asks for a low-cost platform that stays in polar water and reports the sea and the air around it. This is a simulation of our design in the kind of sea it is meant for: Prydz Bay, off India’s station Bharati.',
    points: [
      'The hull you see is drawn from our own CAD files, part for part, at its true size.',
      'Weather, sea, ice and seals are simulated. A new visit draws a new scene.',
      'Nothing has been built or tested yet. Every figure is a design value.',
    ],
    metrics: [
      ['Place', "68°22'S, 76°45'E"],
      ['Weather', 'Simulated'],
      ['Status', 'Design'],
    ],
  },
  {
    id: 'hull',
    tag: 'The hull',
    title: 'Shaped by the ice',
    subTitle: 'Hull DHRUVA-H2.3, printed in quadrants',
    icon: CircleDot,
    view: 'buoy',
    season: 'summer',
    desc: 'Ice that closes on a straight wall crushes it. This wall leans out by 25° at the waterline, so closing ice lifts the hull instead. There is no mast: nothing stands above the deck for ice to grip or wind to load.',
    points: [
      'Keel can in the sea, the warmest place there is; ice belt Ø320 above it.',
      'A ring keel 400 mm under the hull keeps it upright: GM 105 mm, calculated.',
      'Designed for new ice up to 50 mm. Not rated for moving ice; the cold tests are still to come.',
    ],
    metrics: [
      ['Volume', '20.7 L'],
      ['Mass', '12.3 kg'],
      ['Draught', '262 mm'],
    ],
  },
  {
    id: 'electronics',
    tag: 'Inside',
    title: 'One board that lifts out',
    subTitle: 'Carrier DHRUVA-C1 Rev C, routed and checked',
    icon: Cpu,
    view: 'electronics',
    season: 'summer',
    desc: 'The lid is off and the deck is lifted: the electronics hang from the deck plate on one tray. Brains and sensors plug into sockets and every cable unplugs, so a dead part is swapped by hand.',
    points: [
      'An always-on supervisor wakes the main computer only for a report.',
      'One board, two builds: rechargeable for a demonstration, primary cells for the cold.',
      'No solar panel: cells cannot be charged below 0 °C, and the polar winter has no sun.',
    ],
    metrics: [
      ['Board', '105 × 85 mm'],
      ['Connections', '286 of 286'],
      ['Rule errors', '0'],
    ],
  },
  {
    id: 'pod',
    tag: 'The pod',
    title: 'A cast to ten metres',
    subTitle: 'Winch W1 and the profiling pod, an optional module',
    icon: Waves,
    view: 'ctd',
    season: 'summer',
    cast: true,
    // Lower left: the pod carries its own label on its right.
    corner: 0,
    desc: 'A sealed pod with its own battery and memory goes down on a 0.8 mm line that carries load only. It logs by itself and hands its data over by radio once it is back in its dry tube. No wire, no slip ring, no wet plug.',
    points: [
      'A worm gear holds the pod with the power off: nothing draws current between casts.',
      'A real cast takes about three minutes each way. It is shown ten times faster here.',
      'The module can be left out, and can fail, without stopping the buoy.',
    ],
    metrics: [
      ['Depth', '10 m'],
      ['Energy a cast', '0.16 Wh'],
      ['Line', '12 m'],
    ],
  },
  {
    id: 'ice',
    tag: 'Ice',
    title: 'What it does when the sea freezes',
    subTitle: 'The ice rule, a named deliverable of the problem',
    icon: Snowflake,
    view: 'wide',
    season: 'winter',
    desc: 'A hull that lies still for half an hour in water at its freezing point is frozen in. The buoy then changes its state: it brings the pod home, stops casting, and sends one status message a day until the sea moves again.',
    points: [
      'The motion sensor gives the heave; a thermistor gives the water temperature.',
      'Even in open water there is no cast below −2 °C inside: a wet line would freeze on the drum.',
      'The rule is defined. The firmware that runs it is not written yet.',
    ],
    metrics: [
      ['State', 'ICE'],
      ['Pod', 'Stowed'],
      ['Reports', '1 a day'],
    ],
  },
  {
    id: 'seals',
    tag: 'An idea',
    title: 'Where no buoy can go',
    subTitle: 'The second layer of the entry: a logger on a seal',
    icon: Eye,
    view: 'seal',
    season: 'summer',
    desc: 'Under fast ice no buoy floats. Seals dive there every day. The second idea of our entry is to let them carry a small logger and to collect its data when the animal comes up near the buoy.',
    points: [
      'Such tags exist: research teams have used them on seals for some twenty years.',
      'In our project this is an idea only. We build no tag and none is designed.',
      'The seals in this picture are drawn at their true size beside the buoy.',
    ],
    metrics: [
      ['Status', 'Idea'],
      ['Built by us', 'Nothing'],
      ['Seal', '2.8 m'],
    ],
  },
  {
    id: 'status',
    tag: 'Where it stands',
    title: 'What we build first',
    subTitle: 'The base build: hull H3 with fixed probes',
    icon: ClipboardCheck,
    view: 'buoy',
    season: 'summer',
    desc: 'Moving parts are where a small buoy fails. So the first build has none: the same cone, belt and lid on a short keel can, with fixed probes proposed for water temperature, conductivity, waves, air pressure and air temperature. The winch you saw is the optional module.',
    points: [
      'It reports by LoRa at 865–867 MHz; the message is short enough for a satellite.',
      'A website shows the reports; it runs today, on simulated data.',
      'Open before any claim: leak test, cold tests, measured currents, range of the radio.',
    ],
    metrics: [
      ['Hardware', 'Not built'],
      ['Website', 'Running'],
      ['Tests', 'To come'],
    ],
  },
];

export const TOUR_SECONDS = SLIDES.length * SLIDE_SECONDS;
