// Shared rig definition for the "body-kun" style mannequin.
//
// Used by:
//   - src/fighter.js              -> builds the in-game procedural mannequin
//   - tools/generate-bbmodel.mjs  -> writes models/mannequin.bbmodel for Blockbench
//
// Units are metres. Each joint's `offset` is relative to its parent joint in the
// rest pose (standing straight, arms hanging down, facing +Z). `part` describes
// the body segment attached to the joint: `c` = centre (joint-local), `s` = size.
//
// If you remodel the character in Blockbench (e.g. with the Meshy plugin), keep
// these group names so the game can find and animate the bones.

const side = (name, parent, offset, part) => [
  { name: `${name}_l`, parent: parent && parent.replace('#', 'l'), offset, part },
  { name: `${name}_r`, parent: parent && parent.replace('#', 'r'), offset: [-offset[0], offset[1], offset[2]], part },
];

export const JOINTS = [
  { name: 'hips', parent: null, offset: [0, 0.98, 0], part: { shape: 'pelvis', c: [0, -0.03, 0], s: [0.3, 0.17, 0.19] } },
  { name: 'spine', parent: 'hips', offset: [0, 0.07, 0], part: { shape: 'abdomen', c: [0, 0.09, 0], s: [0.25, 0.2, 0.16] } },
  { name: 'chest', parent: 'spine', offset: [0, 0.18, 0], part: { shape: 'chest', c: [0, 0.14, 0], s: [0.38, 0.3, 0.21] } },
  { name: 'neck', parent: 'chest', offset: [0, 0.28, 0], part: { shape: 'capsule', seams: false, c: [0, 0.04, 0], s: [0.08, 0.12, 0.08] } },
  { name: 'head', parent: 'neck', offset: [0, 0.08, 0], part: { shape: 'head', c: [0, 0.12, 0.01], s: [0.19, 0.25, 0.21] } },
  ...side('upper_arm', 'chest', [0.215, 0.22, 0], { shape: 'capsule', c: [0, -0.14, 0], s: [0.095, 0.3, 0.095] }),
  ...side('forearm', 'upper_arm_#', [0, -0.29, 0], { shape: 'capsule', c: [0, -0.13, 0], s: [0.085, 0.27, 0.085] }),
  ...side('hand', 'forearm_#', [0, -0.27, 0], { shape: 'hand', c: [0, -0.08, 0], s: [0.05, 0.17, 0.095] }),
  ...side('thigh', 'hips', [0.1, -0.05, 0], { shape: 'capsule', c: [0, -0.22, 0], s: [0.15, 0.47, 0.15] }),
  ...side('shin', 'thigh_#', [0, -0.44, 0], { shape: 'capsule', c: [0, -0.21, 0], s: [0.11, 0.45, 0.11] }),
  ...side('foot', 'shin_#', [0, -0.43, 0], { shape: 'foot', c: [0, -0.02, 0.04], s: [0.11, 0.08, 0.25] }),
];

// Parents must come before children (the builders rely on this order).
{
  const byName = Object.fromEntries(JOINTS.map((j) => [j.name, j]));
  const depth = (j) => (j.parent ? 1 + depth(byName[j.parent]) : 0);
  const depths = new Map(JOINTS.map((j) => [j, depth(j)]));
  JOINTS.sort((a, b) => depths.get(a) - depths.get(b));
}

export const JOINT_NAMES = JOINTS.map((j) => j.name);

/** World-space rest position of every joint (metres). */
export function restWorldPositions() {
  const out = {};
  for (const j of JOINTS) {
    const p = j.parent ? out[j.parent] : [0, 0, 0];
    out[j.name] = [p[0] + j.offset[0], p[1] + j.offset[1], p[2] + j.offset[2]];
  }
  return out;
}
