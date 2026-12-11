import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { JOINTS } from './rig.js';
import { POSES, POSE_SPEED } from './poses.js';

export const LEVEL_NAMES = ['BASE', 'ASCENDED I', 'ASCENDED II', 'ASCENDED III'];
export const MAX_LEVEL = 3;

export const PALETTES = {
  hero: {
    body: 0xd8d8da, line: 0x141414, tint: 0xffffff,
    aura: [0xcfe8ff, 0xffc61a, 0xffe14a, 0x3ccfff],
    glow: [0x000000, 0xffa200, 0xffd23a, 0x1ec8ff],
  },
  rival: {
    body: 0x3c3e46, line: 0x8a1414, tint: 0x4a4d55,
    aura: [0xffa0a0, 0xff3b3b, 0xff2a7a, 0xb44cff],
    glow: [0x000000, 0xff2a2a, 0xff1f6e, 0xa040ff],
  },
};

// Melee string: tap ATTACK repeatedly. The last hit launches the opponent.
const COMBO = [
  { pose: 'punch_l', dur: 0.28, hitAt: 0.1, dmg: 34 },
  { pose: 'punch_r', dur: 0.28, hitAt: 0.1, dmg: 34 },
  { pose: 'kick_r', dur: 0.32, hitAt: 0.13, dmg: 44 },
  { pose: 'kick_l', dur: 0.32, hitAt: 0.13, dmg: 44 },
  { pose: 'smash', dur: 0.55, hitAt: 0.24, dmg: 90, knock: true },
];

const KI_TRANSFORM = 50;
const KI_SUPER = 40;
const KI_VANISH = 25;
const KI_BLAST = 5;

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const ZERO = [0, 0, 0];
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const clamp = THREE.MathUtils.clamp;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- model building

const T = 0.0065; // seam line thickness

function ellipseGeo(a, b, plane) {
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const u = Math.cos(t) * (a + T * 0.4), v = Math.sin(t) * (b + T * 0.4);
    pts.push(plane === 'xz' ? new THREE.Vector3(u, 0, v) : plane === 'yz' ? new THREE.Vector3(0, u, v) : new THREE.Vector3(u, v, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, T, 5, true);
}

function lineGeo(len) {
  return new THREE.CylinderGeometry(T, T, len, 5, 1);
}

function addPart(joint, part, bodyMat, lineMat) {
  const [cx, cy, cz] = part.c;
  const [sx, sy, sz] = part.s;
  const body = (geo, x = cx, y = cy, z = cz) => {
    const m = new THREE.Mesh(geo, bodyMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    joint.add(m);
    return m;
  };
  const seam = (geo, x = cx, y = cy, z = cz) => {
    const m = new THREE.Mesh(geo, lineMat);
    m.position.set(x, y, z);
    joint.add(m);
    return m;
  };
  const ellipsoid = (rx, ry, rz, x = cx, y = cy, z = cz) => {
    const m = body(new THREE.SphereGeometry(1, 28, 18), x, y, z);
    m.scale.set(rx, ry, rz);
    return m;
  };
  const rx = sx / 2, ry = sy / 2, rz = sz / 2;

  switch (part.shape) {
    case 'capsule': {
      const r = Math.min(sx, sz) / 2;
      const len = Math.max(sy - 2 * r, 0.01);
      body(new THREE.CapsuleGeometry(r, len, 6, 16));
      if (part.seams !== false) {
        for (const k of [-0.42, 0.42]) seam(ellipseGeo(r, r, 'xz'), cx, cy + k * len, cz);
        seam(lineGeo(len), cx, cy, cz + r);
        seam(lineGeo(len), cx, cy, cz - r);
      }
      break;
    }
    case 'chest': {
      ellipsoid(rx, ry, rz);
      const h = -0.3, f = Math.sqrt(1 - h * h);
      seam(ellipseGeo(rx * f, rz * f, 'xz'), cx, cy + h * ry, cz);
      seam(ellipseGeo(ry, rz, 'yz'));
      // collar bone line
      const h2 = 0.62, f2 = Math.sqrt(1 - h2 * h2);
      seam(ellipseGeo(rx * f2, rz * f2, 'xz'), cx, cy + h2 * ry, cz);
      break;
    }
    case 'abdomen': {
      ellipsoid(rx, ry, rz);
      seam(ellipseGeo(ry, rz, 'yz'));
      seam(ellipseGeo(rx, rz, 'xz'));
      break;
    }
    case 'pelvis': {
      ellipsoid(rx, ry, rz);
      const h = 0.45, f = Math.sqrt(1 - h * h);
      seam(ellipseGeo(rx * f, rz * f, 'xz'), cx, cy + h * ry, cz);
      seam(ellipseGeo(ry, rz, 'yz'));
      break;
    }
    case 'head': {
      ellipsoid(rx, ry, rz);
      seam(ellipseGeo(ry, rz, 'yz'));
      seam(ellipseGeo(rx, ry, 'xy'), cx, cy, cz);
      const h = 0.05, f = Math.sqrt(1 - h * h);
      seam(ellipseGeo(rx * f, rz * f, 'xz'), cx, cy + h * ry, cz);
      break;
    }
    case 'hand': {
      ellipsoid(rx, ry, rz);
      ellipsoid(rx * 0.7, ry * 0.45, rz * 0.3, cx, cy + ry * 0.25, cz + rz * 0.95); // thumb
      break;
    }
    case 'foot': {
      body(new RoundedBoxGeometry(sx, sy, sz, 3, 0.035));
      const top = seam(lineGeo(sz * 0.9), cx, cy + ry, cz);
      top.rotation.x = Math.PI / 2;
      break;
    }
    default:
      ellipsoid(rx, ry, rz);
  }
}

/** Build the body-kun style mannequin out of primitives. */
export function buildMannequin(palette) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: palette.body, roughness: 0.5, metalness: 0.05 });
  const lineMat = new THREE.MeshStandardMaterial({ color: palette.line, roughness: 0.35, emissive: 0x000000 });
  const root = new THREE.Group();
  const joints = {};
  for (const j of JOINTS) {
    const g = new THREE.Group();
    g.name = j.name;
    g.position.fromArray(j.offset);
    (j.parent ? joints[j.parent] : root).add(g);
    joints[j.name] = g;
    addPart(g, j.part, bodyMat, lineMat);
  }
  return { root, joints, lineMat, bodyMat };
}

/** Use a model exported from Blockbench (glTF/GLB) whose groups are named like rig.js. */
function fromTemplate(template, palette) {
  const root = SkeletonUtils.clone(template);
  const joints = {};
  for (const j of JOINTS) {
    const o = root.getObjectByName(j.name);
    if (!o) {
      console.warn(`[fighter] GLB is missing bone "${j.name}" - falling back to procedural mannequin`);
      return null;
    }
    joints[j.name] = o;
  }
  const tint = new THREE.Color(palette.tint);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.material = o.material.clone();
    if (o.material.color) o.material.color.multiply(tint);
  });
  const lineMat = new THREE.MeshStandardMaterial(); // not visible; keeps the glow code path uniform
  return { root, joints, lineMat };
}

// ---------------------------------------------------------------- aura shell

const auraVert = /* glsl */`
  uniform float time;
  varying vec3 vN; varying vec3 vV; varying float vY;
  void main() {
    vec3 p = position;
    float flick = sin(p.y * 9.0 - time * 14.0) * 0.5 + sin(atan(p.z, p.x) * 5.0 + time * 9.0) * 0.5;
    p += normal * (0.06 + 0.07 * flick) * smoothstep(-1.0, 1.0, p.y);
    p.y += max(0.0, p.y) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y;
    gl_Position = projectionMatrix * mv;
  }`;
const auraFrag = /* glsl */`
  uniform vec3 color; uniform float opacity;
  varying vec3 vN; varying vec3 vV; varying float vY;
  void main() {
    float f = pow(1.0 - abs(dot(vN, vV)), 1.6);
    float a = f * opacity * (0.75 + 0.25 * smoothstep(-1.0, 1.0, vY));
    gl_FragColor = vec4(color * a * 1.4, 1.0);
  }`;

// ---------------------------------------------------------------- fighter

export class Fighter {
  constructor(game, { palette, name, template }) {
    this.game = game;
    this.palette = palette;
    this.name = name;
    const m = (template && fromTemplate(template, palette)) || buildMannequin(palette);
    this.root = m.root;
    this.joints = m.joints;
    this.lineMat = m.lineMat;
    for (const j of Object.values(this.joints)) j.rotation.order = 'ZYX';
    this.rest = {};
    for (const [n, j] of Object.entries(this.joints)) this.rest[n] = j.rotation.clone();
    this.restHipsY = this.joints.hips.position.y;
    game.scene.add(this.root);

    this.auraMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, color: { value: new THREE.Color() }, opacity: { value: 0 } },
      vertexShader: auraVert, fragmentShader: auraFrag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), this.auraMat);
    this.aura.scale.set(0.62, 1.15, 0.52);
    this.aura.position.y = 0.0;
    this.aura.renderOrder = 5;
    this.joints.hips.add(this.aura);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, 1);
    this.right = new THREE.Vector3(-1, 0, 0);
    this.dir3 = new THREE.Vector3(0, 0, 1);
    this._chest = new THREE.Vector3();
    this.extra = {};
    this.maxHp = 1000;
    this.opponent = null;
    this.reset(new THREE.Vector3(), 0);
  }

  reset(pos, yaw) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.hp = this.maxHp;
    this.ki = 30;
    this.flying = false;
    this.grounded = true;
    this.invuln = 0;
    this.dashCd = 0;
    this.blastCd = 0;
    this.hitCounter = 0;
    this.auraLevel = 0;
    this.animTime = Math.random() * 10;
    this.setLevel(0);
    this.enter('free');
    this.pose = 'idle';
  }

  get chest() {
    const low = this.state === 'ko' && this.grounded;
    return this._chest.set(this.pos.x, this.pos.y + (low ? 0.25 : 1.25), this.pos.z);
  }

  auraColor() { return this.palette.aura[this.level]; }

  setLevel(l) {
    this.level = clamp(l, 0, MAX_LEVEL);
    this.speedMult = 1 + this.level * 0.18;
    this.dmgMult = 1 + this.level * 0.25;
    this.lineMat.emissive.setHex(this.palette.glow[this.level]);
    this.lineMat.emissiveIntensity = this.level ? 2.4 : 0;
    this.root.scale.setScalar(1 + this.level * 0.025);
  }

  enter(state, dur = 0) {
    if (this.state === 'knock') this.joints.hips.rotation.x = wrapAngle(this.joints.hips.rotation.x);
    this.state = state;
    this.stateTime = 0;
    this.stateDur = dur;
  }

  setPose(name) { this.pose = name; }

  // ------------------------------------------------------------ main update

  update(dt, inp) {
    const g = this.game;
    const op = this.opponent;
    this.stateTime += dt;
    this.animTime += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.dashCd -= dt;
    this.blastCd -= dt;

    const toOp = tmpA.subVectors(op.chest, this.chest);
    const dist = toOp.length();
    this.dist = dist;
    if (dist > 1e-3) this.dir3.copy(toOp).divideScalar(dist);
    tmpB.set(toOp.x, 0, toOp.z);
    if (tmpB.lengthSq() > 1e-4) this.fwd.copy(tmpB.normalize());
    this.right.set(-this.fwd.z, 0, this.fwd.x);

    // Ki: slow passive regen; ascended forms slowly drain it.
    if (this.state !== 'ko') {
      this.ki = Math.min(100, this.ki + 1.6 * dt);
      if (this.level > 0 && !['charge', 'transform'].includes(this.state)) {
        this.ki -= 1.3 * this.level * dt;
        if (this.ki <= 0) {
          this.ki = 0;
          this.setLevel(this.level - 1);
          g.onLevelChange(this, false);
        }
      }
    }

    const P = inp.pressed, H = inp.held;
    if ((this.state === 'hitstun' || this.state === 'knock') && P.dash && this.ki >= KI_VANISH) this.vanish();

    switch (this.state) {
      case 'free': this.updateFree(dt, inp); break;
      case 'rush': this.updateRush(dt); break;
      case 'combo': this.updateCombo(dt, inp); break;
      case 'blast':
        this.moveInput(dt, inp, 0.45);
        if (P.blast && this.stateTime > 0.09 && this.ki >= KI_BLAST && this.blastCd <= 0) this.fireBlast();
        else if (this.stateTime > 0.22) this.enter('free');
        break;
      case 'dash':
        this.vel.copy(this.dashDir).multiplyScalar(34 * this.speedMult);
        this.setPose(this.flying ? 'fly' : 'rush');
        this.afterimage();
        if (this.stateTime > 0.22) { this.vel.multiplyScalar(0.35); this.enter('free'); }
        break;
      case 'charge':
        this.damp(dt, 8);
        this.ki = Math.min(100, this.ki + 30 * dt);
        this.setPose('charge');
        if (!H.charge || anyPressed(P)) { this.enter('free'); this.updateFree(dt, inp); }
        break;
      case 'guard':
        this.damp(dt, 8);
        this.setPose('guard');
        if (!H.guard) this.enter('free');
        break;
      case 'transform':
        this.damp(dt, 10);
        this.setPose('transform');
        if (!this.transformDone && this.stateTime >= 0.7) {
          this.transformDone = true;
          this.ki = Math.max(0, this.ki - KI_TRANSFORM);
          this.setLevel(this.level + 1);
          this.hp = Math.min(this.maxHp, this.hp + 40);
          g.onLevelChange(this, true);
        }
        if (this.stateTime >= 1.25) this.enter('free');
        break;
      case 'beamCharge': {
        this.damp(dt, 10);
        this.setPose('beam_charge');
        this.joints.hand_r.getWorldPosition(tmpC);
        for (let i = 0; i < 3; i++) {
          tmpB.set(rnd(), rnd(), rnd()).normalize().multiplyScalar(1.4);
          g.fx.particles.spawn(tmpC.x + tmpB.x, tmpC.y + tmpB.y, tmpC.z + tmpB.z, -tmpB.x * 3.2, -tmpB.y * 3.2, -tmpB.z * 3.2, this.auraColor(), 0.45, 0.4);
        }
        g.fx.particles.spawn(tmpC.x, tmpC.y, tmpC.z, 0, 0, 0, 0xffffff, 0.5 + this.stateTime * 1.4, 0.06);
        if (this.stateTime >= 0.75) { this.enter('beam'); g.spawnBeam(this); }
        break;
      }
      case 'beam':
        this.damp(dt, 10);
        this.setPose('beam_fire');
        break;
      case 'recover':
        this.damp(dt, 6);
        if (this.stateTime >= (this.stateDur || 0.25)) this.enter('free');
        break;
      case 'hitstun':
        this.damp(dt, 5);
        if (this.stateTime >= this.stateDur) this.enter('free');
        break;
      case 'knock':
        this.vel.multiplyScalar(Math.exp(-1.7 * dt));
        this.setPose('tumble');
        if (this.stateTime >= 0.8) {
          this.flying = this.pos.y > 0.4;
          this.enter('free');
        }
        break;
      case 'ko':
        this.setPose(this.grounded ? 'ko' : 'tumble');
        if (this.grounded) this.damp(dt, 4);
        break;
      case 'win':
        this.damp(dt, 6);
        this.setPose(this.flying ? 'hover' : 'win');
        if (this.flying && !H.down) this.vel.y = -4; // drift down to land
        break;
    }

    this.integrate(dt, H);
    this.updateVisuals(dt);
  }

  updateFree(dt, inp) {
    const P = inp.pressed, H = inp.held;
    const g = this.game;
    if (P.transform && this.ki >= KI_TRANSFORM && this.level < MAX_LEVEL) {
      this.transformDone = false;
      g.sfx.transform();
      return this.enter('transform');
    }
    if (P.transform && this.level >= MAX_LEVEL && this === g.p1) g.toast('Max ascension reached');
    else if (P.transform && this === g.p1) g.toast(`Need ${KI_TRANSFORM} ki to ascend`);
    if (P.super) {
      if (this.ki >= KI_SUPER) { this.ki -= KI_SUPER; g.sfx.charge(); return this.enter('beamCharge'); }
      if (this === g.p1) g.toast(`Need ${KI_SUPER} ki for SUPER`);
    }
    if (P.attack) {
      if (this.dist > 2.6) { this.flying = this.flying || this.opponent.pos.y > 0.5 || !this.grounded; g.sfx.dash(); return this.enter('rush'); }
      return this.startCombo(0);
    }
    if (P.blast && this.ki >= KI_BLAST && this.blastCd <= 0) return this.fireBlast();
    if (P.dash && this.dashCd <= 0) return this.startDash(inp);
    const moving = Math.hypot(inp.mx, inp.my) > 0.15;
    if (H.charge && !moving) { g.sfx.charge(); return this.enter('charge'); }
    if (H.guard) return this.enter('guard');

    this.moveInput(dt, inp, 1);
    if (H.up && !this.flying) {
      this.flying = true;
      this.vel.y = Math.max(this.vel.y, 10);
      if (this.grounded) g.fx.dust(this.pos, 0.6);
    }

    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.flying || !this.grounded) this.setPose(hs > 6 || Math.abs(this.vel.y) > 7 ? 'fly' : 'hover');
    else this.setPose(hs > 1.5 ? 'run' : 'idle');
  }

  moveInput(dt, inp, scale) {
    const H = inp.held;
    const spd = (this.flying ? 14 : 10) * this.speedMult * scale;
    let my = inp.my;
    if (this.dist < 1.6 && my > 0) my = 0;
    const tx = (this.fwd.x * my + this.right.x * inp.mx) * spd;
    const tz = (this.fwd.z * my + this.right.z * inp.mx) * spd;
    const k = 1 - Math.exp(-(this.flying ? 6 : 12) * dt);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.z += (tz - this.vel.z) * k;
    if (this.flying) {
      const vy = H.up ? 12 * this.speedMult : H.down ? -12 * this.speedMult : 0;
      this.vel.y += (vy - this.vel.y) * (1 - Math.exp(-6 * dt));
    }
  }

  damp(dt, k) {
    const d = Math.exp(-k * dt);
    this.vel.x *= d; this.vel.z *= d;
    if (this.flying) this.vel.y *= d;
  }

  updateRush(dt) {
    this.vel.copy(this.dir3).multiplyScalar(36 * this.speedMult);
    if (!this.flying) this.vel.y = Math.max(0, this.vel.y);
    this.setPose('rush');
    this.afterimage();
    if (this.dist < 1.9) this.startCombo(0);
    else if (this.stateTime > 1.0) this.enter('free');
  }

  startCombo(i) {
    this.enter('combo');
    this.combo = i;
    this.queued = false;
    this.hitDone = false;
    this.setPose(COMBO[i].pose);
    if (this.opponent.pos.y > 0.5 && !this.flying) this.flying = true;
  }

  updateCombo(dt, inp) {
    const c = COMBO[this.combo];
    const vy = this.vel.y;
    this.vel.copy(this.dir3).multiplyScalar(clamp((this.dist - 1.3) * 8, -4, 14));
    if (!this.flying) this.vel.y = vy;
    if (inp.pressed.attack && this.stateTime > 0.06) this.queued = true;
    if (!this.hitDone && this.stateTime >= c.hitAt) {
      this.hitDone = true;
      if (this.dist < 2.4) {
        this.opponent.receiveHit({ dmg: c.dmg * this.dmgMult, stun: 0.42, knock: c.knock, from: this, kind: 'melee', push: 2 });
      } else this.game.sfx.whiff();
    }
    if (this.stateTime >= c.dur) {
      if (this.queued && this.combo < COMBO.length - 1) this.startCombo(this.combo + 1);
      else this.enter('recover', c.knock ? 0.35 : 0.22);
    }
  }

  fireBlast() {
    this.ki -= KI_BLAST;
    this.blastCd = 0.13;
    this.blastHand = !this.blastHand;
    this.enter('blast');
    this.setPose(this.blastHand ? 'blast_r' : 'blast_l');
    this.game.spawnBlast(this, this.blastHand ? this.joints.hand_r : this.joints.hand_l);
  }

  startDash(inp) {
    const d = tmpB.set(0, 0, 0)
      .addScaledVector(this.fwd, inp.my)
      .addScaledVector(this.right, inp.mx);
    if (d.lengthSq() < 0.02) d.copy(this.fwd);
    if (this.flying) d.y = inp.held.up ? 0.8 : inp.held.down ? -0.8 : 0;
    this.dashDir = (this.dashDir || new THREE.Vector3()).copy(d.normalize());
    this.dashCd = 0.35;
    this.invuln = 0.18;
    this.game.sfx.dash();
    this.enter('dash');
  }

  vanish() {
    const g = this.game, op = this.opponent;
    g.fx.burst(this.chest, 0xffffff, 20, 6, 0.6, 0.3);
    const behind = tmpB.subVectors(op.pos, this.pos);
    behind.y = 0;
    if (behind.lengthSq() < 1e-4) behind.copy(this.fwd);
    behind.normalize();
    this.pos.copy(op.pos).addScaledVector(behind, 1.8);
    this.vel.set(0, 0, 0);
    this.ki -= KI_VANISH;
    this.invuln = 0.4;
    this.flying = op.flying || op.pos.y > 0.3;
    this.enter('free');
    if (['combo', 'rush', 'blast'].includes(op.state)) op.enter('recover', 0.4);
    g.fx.burst(this.chest, 0xffffff, 20, 6, 0.6, 0.3);
    g.sfx.vanish();
    g.onVanish(this);
  }

  afterimage() {
    const c = this.chest;
    for (let i = 0; i < 2; i++) {
      this.game.fx.particles.spawn(c.x + rnd(0.3), c.y + rnd(0.7), c.z + rnd(0.3), 0, 0, 0, this.auraColor(), 0.9, 0.25);
    }
  }

  /** Returns 'miss' | 'guard' | 'hit' | 'ko'. */
  receiveHit({ dmg, stun = 0.35, knock = false, from, kind = 'melee', push = 3 }) {
    const g = this.game;
    if (this.state === 'ko' || this.state === 'transform' || this.invuln > 0 || g.state !== 'fight') return 'miss';
    const dir = tmpC.subVectors(this.chest, from.chest);
    if (dir.lengthSq() < 1e-4) dir.copy(from.fwd);
    dir.normalize();
    const hitPoint = tmpB.copy(this.chest).addScaledVector(dir, -0.35);
    const heavy = knock || kind === 'beam';

    if (this.state === 'guard') {
      this.hp -= dmg * 0.15;
      this.ki = Math.min(100, this.ki + 2);
      this.vel.addScaledVector(dir, push * 0.8);
      g.fx.guardSpark(hitPoint);
      g.sfx.guard();
      if (this.hp <= 0) this.hp = 1;
      return 'guard';
    }

    this.hp -= dmg;
    this.hitCounter++;
    from.ki = Math.min(100, from.ki + (kind === 'melee' ? 3 : 1));
    this.ki = Math.min(100, this.ki + 1.5);
    g.fx.hitSpark(hitPoint, from.auraColor(), heavy);
    g.sfx.hit(heavy);
    if (kind === 'melee') g.hitstop(knock ? 0.13 : 0.05);
    g.shake(knock ? 0.5 : kind === 'beam' ? 0.12 : 0.18);

    if (this.hp <= 0) {
      this.hp = 0;
      this.flying = false;
      this.enter('ko');
      this.vel.copy(dir).multiplyScalar(16);
      this.vel.y = 7;
      g.onKO(this);
      return 'ko';
    }
    if (knock) {
      this.enter('knock');
      this.vel.copy(dir).multiplyScalar(30);
      if (!this.flying && this.grounded) this.vel.y = 9;
      else this.vel.y += 2;
      g.fx.shockwave(hitPoint, from.auraColor(), 3);
    } else {
      this.enter('hitstun', stun);
      this.vel.copy(dir).multiplyScalar(push);
      if (!this.flying) this.vel.y = Math.max(this.vel.y, 0);
      this.setPose(this.hitCounter % 2 ? 'hit' : 'hit2');
    }
    return 'hit';
  }

  // ------------------------------------------------------------ physics

  integrate(dt, H) {
    const g = this.game;
    const arena = g.arena;
    const gravityOn = !this.flying && this.state !== 'rush' && this.state !== 'dash';
    if (gravityOn) this.vel.y -= 26 * dt;
    this.pos.addScaledVector(this.vel, dt);

    // Rock pillars: push out from the sides, stand on the tops.
    let groundY = arena.groundHeight(this.pos.x, this.pos.z);
    for (const o of arena.obstacles) {
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z;
      const d = Math.hypot(dx, dz);
      if (this.pos.y >= o.h - 0.6) {
        if (d < o.r * 0.9) groundY = Math.max(groundY, o.h);
      } else if (d < o.r + 0.45) {
        const push = (o.r + 0.45 - d) / (d || 1);
        this.pos.x += dx * push; this.pos.z += dz * push;
        if (this.state === 'knock' && this.vel.length() > 12) {
          g.fx.dust(this.pos, 1); g.shake(0.35); g.sfx.hit(true);
          this.vel.multiplyScalar(-0.2);
        }
      }
    }

    if (this.pos.y <= groundY) {
      if (this.state === 'knock' && this.vel.y < -8) {
        this.vel.y = -this.vel.y * 0.35;
        g.fx.dust(this.pos, 1.2);
        g.shake(0.3);
      } else if (this.vel.y < 0) this.vel.y = 0;
      this.pos.y = groundY;
      this.grounded = true;
      if (this.flying && (this.vel.y <= 0.5 && !H.up)) this.flying = false;
    } else {
      this.grounded = this.pos.y - groundY < 0.02;
    }

    // Arena bounds
    const R = 175, hr = Math.hypot(this.pos.x, this.pos.z);
    if (hr > R) { this.pos.x *= R / hr; this.pos.z *= R / hr; }
    if (this.pos.y > 110) { this.pos.y = 110; this.vel.y = Math.min(0, this.vel.y); }

    // Don't overlap the opponent
    const op = this.opponent;
    const sep = tmpB.subVectors(this.pos, op.pos);
    const sd = sep.length();
    if (sd < 0.85 && this.state !== 'ko' && op.state !== 'ko') {
      if (sd < 1e-3) sep.copy(this.right); else sep.divideScalar(sd);
      this.pos.addScaledVector(sep, (0.85 - sd) * 0.5);
    }
  }

  // ------------------------------------------------------------ visuals

  updateVisuals(dt) {
    const g = this.game;
    const targetYaw = Math.atan2(this.fwd.x, this.fwd.z);
    this.yaw += wrapAngle(targetYaw - this.yaw) * (1 - Math.exp(-14 * dt));
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    // Dynamic body lean when flying / rushing / dashing
    if (this.pose === 'fly' || this.pose === 'rush') {
      const vf = this.vel.dot(this.fwd), vs = this.vel.dot(this.right);
      const horiz = Math.hypot(vf, vs);
      const lean = clamp(vf / 16, -0.35, 1) * 1.3 * clamp(horiz / (Math.abs(this.vel.y) + 1), 0.2, 1);
      const climb = clamp(this.vel.y / 20, -0.6, 0.6);
      this.extra.hips = [lean - climb * 0.3, 0, -clamp(vs / 16, -1, 1) * 0.6];
      this.extra.head = [-lean * 0.85, 0, 0];
    } else if (this.pose === 'hover') {
      this.root.position.y += Math.sin(this.animTime * 2) * 0.06;
    }

    this.applyPose(dt);
    this.updateAura(dt);
  }

  applyPose(dt) {
    const fn = POSES[this.pose] || POSES.idle;
    const pose = fn(this.animTime, this.stateTime);
    const k = 1 - Math.exp(-(POSE_SPEED[this.pose] || 14) * dt);
    for (const j of JOINTS) {
      const obj = this.joints[j.name];
      const r = pose[j.name] || ZERO;
      const ex = this.extra[j.name] || ZERO;
      const rest = this.rest[j.name];
      const rot = obj.rotation;
      if (j.name === 'hips') rot.x = wrapAngle(rot.x);
      rot.x += (rest.x + r[0] + ex[0] - rot.x) * k;
      rot.y += (rest.y + r[1] + ex[1] - rot.y) * k;
      rot.z += (rest.z + r[2] + ex[2] - rot.z) * k;
    }
    const hips = this.joints.hips;
    hips.position.y += (this.restHipsY + (pose.hipsY || 0) - hips.position.y) * k;
    if (this.state === 'knock' && this.stateTime < 0.55) hips.rotation.x = -this.stateTime * 13;
    this.extra = {};
  }

  updateAura(dt) {
    const g = this.game;
    const powering = ['charge', 'transform', 'beamCharge'].includes(this.state);
    const target = powering ? 1 : this.level > 0 ? 0.32 : (this.state === 'rush' || this.state === 'dash') ? 0.25 : 0;
    this.auraLevel += (target - this.auraLevel) * (1 - Math.exp(-6 * dt));
    const a = this.auraLevel;
    this.auraMat.uniforms.time.value = this.animTime;
    this.auraMat.uniforms.opacity.value = a * (0.85 + Math.sin(this.animTime * 30) * 0.15);
    this.auraMat.uniforms.color.value.setHex(this.auraColor());
    this.aura.visible = a > 0.02;
    if (!this.aura.visible) return;

    const color = this.auraColor();
    const n = Math.random() < (powering ? 1 : 0.45) ? Math.ceil(a * (powering ? 5 : 1.5)) : 0;
    const p = this.pos;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.4;
      g.fx.particles.spawn(p.x + Math.cos(ang) * r, p.y + Math.random() * 1.7, p.z + Math.sin(ang) * r,
        rnd(0.4), 2.5 + Math.random() * 3, rnd(0.4), color, (powering ? 0.35 : 0.22) + Math.random() * 0.3, 0.45);
    }
    // Ascended II+ : crackling sparks
    if (this.level >= 2 && Math.random() < 0.35) {
      for (let i = 0; i < 4; i++) {
        g.fx.particles.spawn(p.x + rnd(0.5), p.y + 0.3 + Math.random() * 1.5, p.z + rnd(0.5),
          rnd(9), rnd(9), rnd(9), i % 2 ? 0xffffff : 0x9fe8ff, 0.18, 0.12);
      }
    }
    if (powering && this.grounded && Math.random() < 0.25) {
      const ang = Math.random() * Math.PI * 2;
      g.fx.particles.spawn(p.x, p.y + 0.05, p.z, Math.cos(ang) * 6, 0.3, Math.sin(ang) * 6, 0x9a8a70, 0.9, 0.5, 2);
    }
  }
}

function anyPressed(P) {
  for (const k in P) if (P[k]) return true;
  return false;
}
