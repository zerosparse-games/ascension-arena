// Procedural key poses for the mannequin rig (see rig.js).
//
// Each pose is a function (t, p) => { jointName: [rx, ry, rz], hipsY }
//   t = continuous animation clock (seconds), p = seconds spent in the current state.
// Rotations are radians in three.js space, Euler order 'ZYX' (the same order
// Blockbench uses for bones). The character faces +Z, its left side is +X.
//   - negative X on a limb swings it forward
//   - positive Z on a left limb raises it sideways (negative Z for the right)
//   - positive X on the hips leans the whole body forward
// tools/generate-bbmodel.mjs exports these as Blockbench animations so they can be
// previewed and tweaked there.

const S = Math.sin;
const PI = Math.PI;

/** Mirror a pose left <-> right. */
export function mirror(pose) {
  const out = {};
  for (const [k, v] of Object.entries(pose)) {
    if (!Array.isArray(v)) { out[k] = v; continue; }
    const key = k.endsWith('_l') ? k.slice(0, -2) + '_r' : k.endsWith('_r') ? k.slice(0, -2) + '_l' : k;
    out[key] = [v[0], -v[1], -v[2]];
  }
  return out;
}
const mirrored = (fn) => (t, p) => mirror(fn(t, p));

const stanceLegs = {
  thigh_l: [-0.35, 0, 0.12], shin_l: [0.45, 0, 0], foot_l: [-0.1, 0, 0],
  thigh_r: [0.2, 0, -0.1], shin_r: [0.4, 0, 0], foot_r: [-0.55, 0, 0],
};

const punchL = () => ({
  hipsY: -0.06,
  hips: [0, -0.4, 0], chest: [0.05, -0.35, 0], head: [0, 0.7, 0],
  upper_arm_l: [-1.57, 0, -0.12], forearm_l: [-0.05, 0, 0],
  upper_arm_r: [-0.7, 0, -0.3], forearm_r: [-2.0, 0, 0],
  thigh_l: [-0.45, 0, 0.1], shin_l: [0.45, 0, 0], thigh_r: [0.35, 0, -0.1], shin_r: [0.35, 0, 0], foot_r: [-0.7, 0, 0],
});

const kickR = () => ({
  hips: [-0.25, 0.35, 0], chest: [0.25, -0.2, 0], head: [0.1, -0.15, 0],
  thigh_r: [-1.75, 0, -0.15], shin_r: [0.1, 0, 0], foot_r: [0.5, 0, 0],
  thigh_l: [0.1, 0, 0.1], shin_l: [0.25, 0, 0],
  upper_arm_l: [-0.8, 0, 0.6], forearm_l: [-1.2, 0, 0],
  upper_arm_r: [0.3, 0, -0.5], forearm_r: [-0.8, 0, 0],
});

const blastR = () => ({
  hips: [0, 0.35, 0], chest: [0, 0.3, 0], head: [0, -0.65, 0],
  upper_arm_r: [-1.57, 0, 0.08], forearm_r: [0, 0, 0], hand_r: [-1.3, 0, 0],
  upper_arm_l: [-0.6, 0, 0.3], forearm_l: [-1.8, 0, 0],
  ...stanceLegs,
});

export const POSES = {
  jump: () => ({
    hips: [.13, -.2, 0], chest: [-.16, .22, 0], head: [-.14, 0, 0],
    thigh_l: [-1.25, 0, .18], shin_l: [1.32, 0, 0], foot_l: [.24, 0, 0],
    thigh_r: [.23, 0, -.1], shin_r: [.54, 0, 0], foot_r: [.48, 0, 0],
    upper_arm_r: [-1.35, 0, -.4], forearm_r: [-1.25, 0, 0],
    upper_arm_l: [.65, 0, .4], forearm_l: [-.55, 0, 0],
  }),
  idle: (t) => ({
    hipsY: -0.05 + S(t * 2.4) * 0.012,
    hips: [0, 0.35, 0], spine: [0.05, -0.15, 0], chest: [0.08 + S(t * 2.4) * 0.025, -0.2, 0], head: [-0.1, 0, 0],
    upper_arm_l: [-0.9, 0, 0.3], forearm_l: [-1.7, 0, 0],
    upper_arm_r: [-0.6, 0, -0.35], forearm_r: [-1.9, 0, 0],
    ...stanceLegs,
  }),

  run: (t) => {
    const w = t * 11;
    return {
      hipsY: -0.07 + Math.abs(S(w)) * 0.05,
      hips: [0.15, 0, 0], chest: [0.15, S(w) * 0.25, 0], head: [-0.25, 0, 0],
      thigh_l: [-S(w) * 0.95 - 0.2, 0, 0.04], shin_l: [0.8 + S(w + 1.6) * 0.65, 0, 0],
      thigh_r: [S(w) * 0.95 - 0.2, 0, -0.04], shin_r: [0.8 + S(w + PI + 1.6) * 0.65, 0, 0],
      upper_arm_l: [S(w) * 0.9, 0, 0.15], forearm_l: [-1.4, 0, 0],
      upper_arm_r: [-S(w) * 0.9, 0, -0.15], forearm_r: [-1.4, 0, 0],
    };
  },

  hover: (t) => ({
    hips: [0.08, 0, 0], chest: [0.05, 0, 0], head: [-0.05, 0, 0],
    upper_arm_l: [-0.5, 0, 0.35 + S(t * 2) * 0.05], forearm_l: [-1.3, 0, 0],
    upper_arm_r: [-0.4, 0, -0.35 - S(t * 2) * 0.05], forearm_r: [-1.5, 0, 0],
    thigh_l: [-0.5, 0, 0.08], shin_l: [0.9 + S(t * 2) * 0.1, 0, 0], foot_l: [0.4, 0, 0],
    thigh_r: [-0.1, 0, -0.08], shin_r: [0.5, 0, 0], foot_r: [0.5, 0, 0],
  }),

  // Lean is added dynamically from velocity (see Fighter.applyPose).
  fly: (t) => ({
    upper_arm_l: [0.35, 0, 0.22], forearm_l: [-0.25, 0, 0],
    upper_arm_r: [0.35, 0, -0.22], forearm_r: [-0.25, 0, 0],
    thigh_l: [0.05, 0, 0.05], shin_l: [0.3 + S(t * 9) * 0.06, 0, 0], foot_l: [0.7, 0, 0],
    thigh_r: [0.18, 0, -0.05], shin_r: [0.55, 0, 0], foot_r: [0.7, 0, 0],
  }),

  rush: () => ({
    upper_arm_r: [-2.95, 0, 0.05], forearm_r: [0, 0, 0],
    upper_arm_l: [0.4, 0, 0.2], forearm_l: [-0.3, 0, 0],
    thigh_l: [0.05, 0, 0.04], shin_l: [0.25, 0, 0], foot_l: [0.8, 0, 0],
    thigh_r: [0.2, 0, -0.04], shin_r: [0.7, 0, 0], foot_r: [0.8, 0, 0],
  }),

  punch_l: punchL,
  punch_r: mirrored(punchL),
  kick_r: kickR,
  kick_l: mirrored(kickR),

  // Heavy finisher: wind up both fists overhead, then hammer down.
  smash: (t, p) => p < 0.2
    ? {
      hips: [-0.25, 0, 0], chest: [-0.3, 0, 0], head: [-0.2, 0, 0],
      upper_arm_l: [-2.9, 0, 0.35], forearm_l: [-0.5, 0, 0],
      upper_arm_r: [-2.9, 0, -0.35], forearm_r: [-0.5, 0, 0],
      thigh_l: [-0.2, 0, 0.1], shin_l: [0.3, 0, 0], thigh_r: [0.1, 0, -0.1], shin_r: [0.3, 0, 0],
    }
    : {
      hipsY: -0.1,
      hips: [0.35, 0, 0], chest: [0.45, 0, 0], head: [-0.5, 0, 0],
      upper_arm_l: [-1.0, 0, -0.15], forearm_l: [-0.2, 0, 0],
      upper_arm_r: [-1.0, 0, 0.15], forearm_r: [-0.2, 0, 0],
      thigh_l: [-0.7, 0, 0.1], shin_l: [0.7, 0, 0], thigh_r: [0.4, 0, -0.1], shin_r: [0.4, 0, 0], foot_r: [-0.8, 0, 0],
    },

  blast_r: blastR,
  blast_l: mirrored(blastR),

  beam_charge: (t) => ({
    hipsY: -0.12,
    hips: [0, 0.9, 0], chest: [0.1, 0.3, 0], head: [0, -1.2, 0],
    upper_arm_r: [0.45, 0, -0.2], forearm_r: [-1.5, 0, 0], hand_r: [0, 0, 0.3],
    upper_arm_l: [-0.1, 0, -0.55], forearm_l: [-1.6, 0, 0], hand_l: [0, 0, -0.3],
    thigh_l: [-0.5, 0, 0.3], shin_l: [0.7, 0, 0], foot_l: [-0.2, 0, -0.3],
    thigh_r: [0.3, 0, -0.3], shin_r: [0.6, 0, 0], foot_r: [-0.9, 0, 0.3],
    spine: [S(t * 40) * 0.01, 0, 0],
  }),

  beam_fire: (t) => ({
    hipsY: -0.1,
    chest: [0.05 + S(t * 50) * 0.015, 0, 0], head: [-0.05, 0, 0],
    upper_arm_l: [-1.57, 0, -0.12], forearm_l: [0, 0, 0], hand_l: [-1.3, 0, 0],
    upper_arm_r: [-1.57, 0, 0.12], forearm_r: [0, 0, 0], hand_r: [-1.3, 0, 0],
    thigh_l: [-0.55, 0, 0.3], shin_l: [0.6, 0, 0], foot_l: [0, 0, -0.3],
    thigh_r: [0.45, 0, -0.25], shin_r: [0.5, 0, 0], foot_r: [-0.9, 0, 0.25],
  }),

  guard: () => ({
    hipsY: -0.08,
    chest: [0.35, 0, 0], head: [0.1, 0, 0],
    upper_arm_l: [-1.15, 0, -0.3], forearm_l: [-2.1, 0, 0],
    upper_arm_r: [-1.25, 0, 0.3], forearm_r: [-2.0, 0, 0],
    ...stanceLegs,
  }),

  charge: (t) => {
    const q = S(t * 45) * 0.025;
    return {
      hipsY: -0.11,
      chest: [-0.25 + q, 0, 0], head: [-0.35, 0, 0],
      upper_arm_l: [0.15, 0, 0.55 + q], forearm_l: [-0.5, 0, 0],
      upper_arm_r: [0.15, 0, -0.55 - q], forearm_r: [-0.5, 0, 0],
      thigh_l: [-0.2, 0, 0.35], shin_l: [0.4, 0, 0], foot_l: [-0.2, 0, -0.3],
      thigh_r: [-0.2, 0, -0.35], shin_r: [0.4, 0, 0], foot_r: [-0.2, 0, 0.3],
    };
  },

  transform: (t, p) => {
    const q = S(t * 60) * 0.03;
    if (p < 0.7) {
      return {
        hipsY: -0.14,
        chest: [-0.5 + q, 0, 0], head: [-0.6, 0, 0],
        upper_arm_l: [-0.2, 0, 0.85], forearm_l: [-1.3, 0, 0],
        upper_arm_r: [-0.2, 0, -0.85], forearm_r: [-1.3, 0, 0],
        thigh_l: [-0.25, 0, 0.4], shin_l: [0.5, 0, 0], foot_l: [-0.25, 0, -0.4],
        thigh_r: [-0.25, 0, -0.4], shin_r: [0.5, 0, 0], foot_r: [-0.25, 0, 0.4],
      };
    }
    return {
      hipsY: -0.04,
      chest: [-0.2, 0, 0], head: [-0.15, 0, 0],
      upper_arm_l: [0.1, 0, 1.0], forearm_l: [-0.3, 0, 0],
      upper_arm_r: [0.1, 0, -1.0], forearm_r: [-0.3, 0, 0],
      thigh_l: [-0.1, 0, 0.3], shin_l: [0.2, 0, 0], thigh_r: [-0.1, 0, -0.3], shin_r: [0.2, 0, 0],
    };
  },

  hit: () => ({
    spine: [-0.2, 0, 0], chest: [-0.45, 0, 0.1], head: [-0.5, 0, 0],
    upper_arm_l: [-0.6, 0, 0.7], forearm_l: [-0.5, 0, 0],
    upper_arm_r: [-0.4, 0, -0.8], forearm_r: [-0.6, 0, 0],
    thigh_l: [-0.4, 0, 0.1], shin_l: [0.6, 0, 0], thigh_r: [0.2, 0, -0.1], shin_r: [0.5, 0, 0],
  }),

  hit2: () => ({
    spine: [0.15, 0.2, 0], chest: [0.35, 0.3, -0.15], head: [0.3, 0.2, 0],
    upper_arm_l: [-0.3, 0, 0.5], forearm_l: [-0.9, 0, 0],
    upper_arm_r: [-0.2, 0, -0.4], forearm_r: [-1.0, 0, 0],
    thigh_l: [-0.6, 0, 0.1], shin_l: [0.9, 0, 0], thigh_r: [0.1, 0, -0.1], shin_r: [0.6, 0, 0],
  }),

  tumble: () => ({
    chest: [-0.3, 0, 0], head: [-0.5, 0, 0],
    upper_arm_l: [-2.4, 0, 0.6], forearm_l: [-0.4, 0, 0],
    upper_arm_r: [-2.4, 0, -0.6], forearm_r: [-0.4, 0, 0],
    thigh_l: [-0.6, 0, 0.15], shin_l: [1.0, 0, 0], thigh_r: [-0.3, 0, -0.15], shin_r: [0.8, 0, 0],
  }),

  ko: () => ({
    hipsY: -0.83,
    hips: [-1.5, 0, 0], head: [0.2, 0.4, 0],
    upper_arm_l: [0, 0, 1.3], forearm_l: [-0.3, 0, 0],
    upper_arm_r: [0, 0, -1.1], forearm_r: [-0.2, 0, 0],
    thigh_l: [0, 0, 0.2], shin_l: [0.1, 0, 0], thigh_r: [-0.2, 0, -0.15], shin_r: [0.4, 0, 0],
  }),

  win: (t) => ({
    chest: [-0.1, 0, 0], head: [-0.25, 0, 0],
    upper_arm_r: [-3.0 + S(t * 3) * 0.05, 0, -0.2], forearm_r: [-0.3, 0, 0],
    upper_arm_l: [0.1, 0, 0.3], forearm_l: [-0.2, 0, 0],
    thigh_l: [0, 0, 0.12], thigh_r: [0, 0, -0.12],
  }),
};

/** How quickly each pose is blended in (higher = snappier). */
export const POSE_SPEED = {
  punch_l: 32, punch_r: 32, kick_l: 30, kick_r: 30, smash: 26, blast_l: 34, blast_r: 34,
  hit: 30, hit2: 30, rush: 18, beam_fire: 24, transform: 16, run: 14, fly: 10, hover: 8,
};

/** Poses that loop over time (used by the Blockbench exporter). */
export const LOOPING = ['idle', 'run', 'hover', 'fly', 'charge', 'win', 'beam_fire', 'beam_charge'];
