#!/usr/bin/env node
// Generates models/mannequin.bbmodel – a Blockbench "Generic Model" of the
// body-kun style mannequin, with one group (bone) per joint from src/rig.js and
// every game pose from src/poses.js as a Blockbench animation.
//
//   node tools/generate-bbmodel.mjs
//
// Open the file in Blockbench (https://www.blockbench.net) to remodel / retexture
// it (e.g. with the Meshy plugin), then File > Export > glTF (.glb) to
// assets/fighter.glb. The game picks that file up automatically.

import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOINTS, restWorldPositions } from '../src/rig.js';
import { POSES, LOOPING } from '../src/poses.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PX = 16; // Blockbench units per metre (glTF export divides by 16)
const r3 = (v) => Math.round(v * 1000) / 1000;
const deg = (rad) => r3((rad * 180) / Math.PI);

// Stable UUIDs so regenerating gives a clean diff.
function uuid(seed) {
  const h = createHash('sha1').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const world = restWorldPositions();

// Blockbench colour markers (0-7) just to make the outliner easier to read.
const colorFor = (name) => (name.endsWith('_l') ? 1 : name.endsWith('_r') ? 3 : name === 'head' ? 5 : 0);

const elements = [];
const groups = {};

for (const j of JOINTS) {
  const w = world[j.name];
  const { c, s } = j.part;
  const from = [0, 1, 2].map((i) => r3((w[i] + c[i] - s[i] / 2) * PX));
  const to = [0, 1, 2].map((i) => r3((w[i] + c[i] + s[i] / 2) * PX));
  const id = uuid(`el:${j.name}`);
  const faces = {};
  for (const f of ['north', 'east', 'south', 'west', 'up', 'down']) faces[f] = { uv: [0, 0, 16, 16], texture: null };
  elements.push({
    name: `${j.name}_mesh`,
    box_uv: false,
    rescale: false,
    locked: false,
    render_order: 'default',
    allow_mirror_modeling: true,
    from,
    to,
    autouv: 0,
    color: colorFor(j.name),
    origin: w.map((v) => r3(v * PX)),
    faces,
    type: 'cube',
    uuid: id,
  });
  groups[j.name] = {
    name: j.name,
    origin: w.map((v) => r3(v * PX)),
    color: colorFor(j.name),
    uuid: uuid(`group:${j.name}`),
    export: true,
    mirror_uv: false,
    isOpen: true,
    locked: false,
    visibility: true,
    autouv: 0,
    children: [id],
  };
}

const outliner = [];
for (const j of JOINTS) {
  if (j.parent) groups[j.parent].children.push(groups[j.name]);
  else outliner.push(groups[j.name]);
}

// Blockbench bone keyframes use Bedrock conventions: rotation X and Y are negated
// relative to three.js, position X is negated. Euler order is ZYX on both sides.
const toBbRot = (r) => ({ x: -deg(r[0]), y: -deg(r[1]), z: deg(r[2]) });

const animations = Object.keys(POSES).map((name) => {
  const loop = LOOPING.includes(name);
  const length = loop ? 1.2 : 0.5;
  const times = loop ? Array.from({ length: 13 }, (_, i) => r3((i / 12) * length)) : [0];
  const animators = {};
  for (const j of JOINTS) {
    const keyframes = [];
    for (const t of times) {
      // Non-looping poses are sampled at p=0.5s so multi-phase poses show their key frame.
      const pose = POSES[name](t, loop ? t : 0.5);
      const rot = pose[j.name];
      if (rot) {
        keyframes.push({
          channel: 'rotation', data_points: [toBbRot(rot)], uuid: uuid(`kf:${name}:${j.name}:r:${t}`),
          time: t, color: -1, interpolation: loop ? 'catmullrom' : 'linear',
        });
      }
      if (j.name === 'hips' && pose.hipsY) {
        keyframes.push({
          channel: 'position', data_points: [{ x: 0, y: r3(pose.hipsY * PX), z: 0 }], uuid: uuid(`kf:${name}:hips:p:${t}`),
          time: t, color: -1, interpolation: loop ? 'catmullrom' : 'linear',
        });
      }
    }
    if (keyframes.length) animators[groups[j.name].uuid] = { name: j.name, type: 'bone', keyframes };
  }
  return {
    uuid: uuid(`anim:${name}`),
    name,
    loop: loop ? 'loop' : 'hold',
    override: false,
    length,
    snapping: 24,
    selected: false,
    anim_time_update: '',
    blend_weight: '',
    start_delay: '',
    loop_delay: '',
    animators,
  };
});

const model = {
  meta: { format_version: '4.10', model_format: 'free', box_uv: false },
  name: 'mannequin',
  model_identifier: '',
  visible_box: [1, 1, 0],
  variable_placeholders: '',
  variable_placeholder_buttons: [],
  timeline_setups: [],
  unhandled_root_fields: {},
  resolution: { width: 16, height: 16 },
  elements,
  outliner,
  textures: [],
  animations,
};

const out = join(root, 'models', 'mannequin.bbmodel');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(model, null, 1));
console.log(`wrote ${out} (${elements.length} cubes, ${animations.length} animations)`);
