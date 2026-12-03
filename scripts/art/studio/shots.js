// Shot list for studio.js. Units are metres; devices sit with their front face
// at z = 0 and their bottom at y. A 1U pitch is 44.45 mm.
const U = 0.04445;
const STACK = [
  { model: 'sw', y: 2 * U },
  { model: 'udm', y: U },
  { model: 'uci', y: 0 },
];
// Printed product names next to each round display (front-face rectangles).
const NAMES = [0, 2].map(k => [-0.2185, k * U + 0.0015, -0.166, k * U + 0.0122]);
const TOP = (i = 1, h = 0.35) => [{ pos: [0, 2.2, 0.9], size: [2.4, h], intensity: 2.2 * i }];
export const SHOTS = {
  check: {
    models: STACK, erase: NAMES,
    camera: { pos: [-0.17, 0.11, 0.25], target: [-0.19, 0.07, 0], fov: 30 },
    env: [{ pos: [0, 2, 2], size: [3, 2], intensity: 1.2 }], spots: [{ pos: [0.8, 1.2, 1.2], intensity: 6, angle: 0.4 }],
    samples: 8, grade: { exposure: 1, sat: 1, vig: 0 },
  },
  rail: {
    models: STACK, erase: NAMES,
    camera: { pos: [0.315, 0.148, 0.072], target: [-0.09, 0.094, 0.0], fov: 22, aperture: 0.0024, focus: 0.18 },
    env: TOP(0.9, 0.12),
    spots: [{ pos: [-0.7, 0.32, 0.14], target: [0.2, 0.1, 0], intensity: 4, angle: 0.25, radius: 0.06 }],
    samples: 720, grade: { exposure: 1.0, sat: 0.4, vig: 0.55, gamma: 1.12 },
  },
  dial: {
    models: STACK, erase: NAMES,
    camera: { pos: [-0.14, 0.13, 0.115], target: [-0.19, 0.111, 0.0], fov: 20, aperture: 0.005 },
    env: TOP(0.35),
    spots: [{ pos: [-0.05, 0.6, 0.2], target: [-0.19, 0.11, 0], intensity: 1.2, angle: 0.2, radius: 0.06 }],
    samples: 128, grade: { exposure: 1.1, sat: 0.5, vig: 0.6 },
  },
  ports: {
    models: STACK, erase: NAMES,
    camera: { pos: [0.03, 0.15, 0.15], target: [-0.03, 0.108, 0.0], fov: 18, aperture: 0.008 },
    env: TOP(0.25),
    spots: [{ pos: [-0.02, 0.75, 0.06], target: [-0.03, 0.11, 0], intensity: 5, angle: 0.18, radius: 0.04 }],
    samples: 128, grade: { exposure: 1.1, sat: 0.4, vig: 0.6 },
  },
  stack: {
    models: STACK, erase: NAMES,
    camera: { pos: [-0.75, 0.42, 1.35], target: [0.0, 0.066, -0.1], fov: 13, aperture: 0.002 },
    env: [{ pos: [0, 2.2, 0.2], size: [2.4, 0.5], intensity: 2.5 }, { pos: [2.4, 0.3, -0.6], size: [0.3, 1.6], intensity: 1.2 }],
    spots: [{ pos: [-0.4, 1.4, 0.6], target: [0, 0.07, -0.1], intensity: 6, angle: 0.22, radius: 0.15 }],
    samples: 96, grade: { exposure: 1.0, sat: 0.4, vig: 0.5 },
  },
  // Portrait version for phones (1:2); the text sits in the dark upper part.
  railTall: {
    models: STACK, erase: NAMES,
    camera: { pos: [0.31, 0.15, 0.085], target: [-0.06, 0.104, 0.0], fov: 46, aperture: 0.0022, focus: 0.19 },
    env: TOP(0.9, 0.12),
    spots: [{ pos: [-0.7, 0.32, 0.14], target: [0.2, 0.1, 0], intensity: 4, angle: 0.25, radius: 0.06 }],
    samples: 720, grade: { exposure: 1.0, sat: 0.4, vig: 0.55, gamma: 1.12 },
  },
  dialTall: {
    models: STACK, erase: NAMES,
    camera: { pos: [-0.15, 0.135, 0.12], target: [-0.19, 0.105, 0.0], fov: 30, aperture: 0.005 },
    env: TOP(0.35),
    spots: [{ pos: [-0.05, 0.6, 0.2], target: [-0.19, 0.11, 0], intensity: 1.2, angle: 0.2, radius: 0.06 }],
    samples: 256, grade: { exposure: 1.1, sat: 0.5, vig: 0.6 },
  },
  // The seam between two units: two lit edges and the vents, nearly abstract.
  seam: {
    models: STACK, erase: NAMES,
    camera: { pos: [0.02, 0.098, 0.12], target: [-0.04, 0.0905, 0.0], fov: 16, aperture: 0.006 },
    env: [{ pos: [0, 2.2, 0.5], size: [2.4, 0.2], intensity: 1.6 }],
    spots: [{ pos: [-0.9, 0.16, 0.12], target: [0.1, 0.09, 0], intensity: 4, angle: 0.15, radius: 0.03 }],
    samples: 256, grade: { exposure: 1.2, sat: 0.4, vig: 0.6 },
  },
  ap: {
    models: [{ model: 'u7', y: 0, rot: [0, Math.PI / 2, 0], emissive: 1, plain: ['Front_Cap_U_AW.001'] }],
    camera: { pos: [0.0, -0.33, 0.2], target: [0, 0.103, -0.02], fov: 30, aperture: 0.004 },
    env: [{ pos: [0, 2.2, -0.4], size: [2.4, 0.5], intensity: 2.0 }, { pos: [-2, 0.3, 0.5], size: [0.3, 1.5], intensity: 0.4 }],
    spots: [{ pos: [0.0, 0.9, 0.35], target: [0, 0.1, 0], intensity: 3, angle: 0.3, radius: 0.12 }],
    samples: 96, grade: { exposure: 1.0, sat: 0.4, vig: 0.55 },
  },
};
