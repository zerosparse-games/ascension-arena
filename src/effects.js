import * as THREE from 'three';

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const _col = new THREE.Color();

/** One-draw-call additive particle system (aura, sparks, trails, dust). */
export class Particles {
  constructor(scene, max = 3000) {
    this.max = max;
    this.cursor = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('palpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;

    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: /* glsl */`
        attribute vec3 pcolor; attribute float psize; attribute float palpha;
        uniform float uScale; varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = pcolor; vAlpha = palpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = psize * uScale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          a *= a;
          gl_FragColor = vec4(vColor * a * vAlpha * 1.6, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  setViewportHeight(h) { this.material.uniforms.uScale.value = h * 0.6; }

  spawn(x, y, z, vx, vy, vz, color, size, life, drag = 0, grav = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    _col.set(color);
    this.col[i3] = _col.r; this.col[i3 + 1] = _col.g; this.col[i3 + 2] = _col.b;
    this.baseSize[i] = size; this.size[i] = size;
    this.life[i] = life; this.maxLife[i] = life;
    this.alpha[i] = 1;
    this.drag[i] = drag; this.grav[i] = grav;
  }

  update(dt) {
    const { pos, vel, life, maxLife, alpha, size, baseSize, drag, grav } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; size[i] = 0; } continue; }
      life[i] -= dt;
      const i3 = i * 3;
      const d = drag[i] ? Math.exp(-drag[i] * dt) : 1;
      vel[i3] *= d; vel[i3 + 1] = vel[i3 + 1] * d - grav[i] * dt; vel[i3 + 2] *= d;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      const k = Math.max(0, life[i] / maxLife[i]);
      alpha[i] = k;
      size[i] = baseSize[i] * (0.4 + 0.6 * k);
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = true; a.pcolor.needsUpdate = true; a.psize.needsUpdate = true; a.palpha.needsUpdate = true;
  }
}

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

/** Short-lived effects: hit sparks, shockwaves, dust. */
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = new Particles(scene, 3500);
    this.transients = [];
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 48);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.sphereGeo = new THREE.SphereGeometry(1, 24, 16);
  }

  burst(p, color, count = 16, speed = 6, size = 0.5, life = 0.4, grav = 0) {
    for (let i = 0; i < count; i++) {
      tmpA.set(rnd(), rnd(), rnd()).normalize().multiplyScalar(speed * (0.3 + Math.random() * 0.7));
      this.particles.spawn(p.x, p.y, p.z, tmpA.x, tmpA.y, tmpA.z, color, size * (0.6 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.6), 3, grav);
    }
  }

  hitSpark(p, color, heavy) {
    this.burst(p, 0xffffff, heavy ? 22 : 10, heavy ? 14 : 9, heavy ? 0.5 : 0.35, 0.25);
    this.burst(p, color, heavy ? 26 : 12, heavy ? 10 : 6, heavy ? 0.9 : 0.6, 0.35);
    this.flashSphere(p, color, heavy ? 1.0 : 0.6, 0.12);
  }

  guardSpark(p) {
    this.burst(p, 0x8fd0ff, 14, 7, 0.4, 0.25);
    this.flashSphere(p, 0x6ab8ff, 0.9, 0.12);
  }

  dust(p, amount = 1) {
    for (let i = 0; i < 18 * amount; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 3 + Math.random() * 5 * amount;
      this.particles.spawn(p.x + Math.cos(a) * 0.3, Math.max(0.1, p.y) + 0.1, p.z + Math.sin(a) * 0.3,
        Math.cos(a) * s, Math.random() * 1.5, Math.sin(a) * s, 0x8a7a64, 1.2 + Math.random(), 0.7, 2.5, 0);
    }
  }

  flashSphere(p, color, radius, dur) {
    const m = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    m.position.copy(p);
    m.scale.setScalar(radius * 0.5);
    this.scene.add(m);
    this.transients.push({ obj: m, t: 0, dur, update: (k) => { m.scale.setScalar(radius * (0.5 + k)); m.material.opacity = 0.9 * (1 - k); } });
  }

  shockwave(p, color, radius = 9) {
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    ring.position.copy(p);
    this.scene.add(ring);
    this.transients.push({ obj: ring, t: 0, dur: 0.6, update: (k) => { ring.scale.setScalar(0.5 + radius * k); ring.material.opacity = 1 - k; } });
    const shell = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    shell.position.copy(p);
    this.scene.add(shell);
    this.transients.push({ obj: shell, t: 0, dur: 0.45, update: (k) => { shell.scale.setScalar(0.5 + radius * 0.6 * k); shell.material.opacity = 0.6 * (1 - k); } });
    this.burst(p, color, 60, 18, 0.9, 0.6);
  }

  update(dt) {
    this.particles.update(dt);
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const tr = this.transients[i];
      tr.t += dt;
      const k = Math.min(1, tr.t / tr.dur);
      tr.update(k);
      if (k >= 1) {
        this.scene.remove(tr.obj);
        tr.obj.material.dispose();
        this.transients.splice(i, 1);
      }
    }
  }
}

const blastGeo = new THREE.SphereGeometry(1, 14, 10);

/** Homing ki blast. */
export class KiBlast {
  constructor(game, owner, origin, dir) {
    this.game = game;
    this.owner = owner;
    this.target = owner.opponent;
    this.pos = origin.clone();
    this.vel = dir.clone().multiplyScalar(42);
    this.color = owner.auraColor();
    this.life = 2.6;
    this.dead = false;
    this.missed = false;
    this.mesh = new THREE.Group();
    const outer = new THREE.Mesh(blastGeo, new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    outer.scale.setScalar(0.34);
    const inner = new THREE.Mesh(blastGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    inner.scale.setScalar(0.17);
    this.mesh.add(outer, inner);
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
  }

  update(dt) {
    const g = this.game;
    this.life -= dt;
    const tc = this.target.chest;
    const to = tmpA.subVectors(tc, this.pos);
    const d = to.length();
    if (!this.missed && d < 0.95) {
      const r = this.target.receiveHit({ dmg: 30 * this.owner.dmgMult, stun: 0.25, from: this.owner, kind: 'blast', push: 2.5 });
      if (r === 'miss') this.missed = true;
      else return this.explode();
    }
    if (!this.missed && this.life > 0.4 && d > 2) {
      to.normalize().multiplyScalar(42);
      this.vel.lerp(to, 1 - Math.exp(-2.0 * dt));
    }
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y < 0.05 || this.life <= 0 || g.arena.hitsObstacle(this.pos)) return this.explode(true);
    this.mesh.position.copy(this.pos);
    const p = this.pos;
    g.fx.particles.spawn(p.x + rnd(0.1), p.y + rnd(0.1), p.z + rnd(0.1), rnd(0.5), rnd(0.5), rnd(0.5), this.color, 0.55, 0.22);
  }

  explode(terrain = false) {
    const g = this.game;
    g.fx.burst(this.pos, this.color, 16, 7, 0.7, 0.35);
    if (terrain && this.pos.y < 1) g.fx.dust(this.pos, 0.5);
    g.scene.remove(this.mesh);
    this.mesh.children.forEach((c) => c.material.dispose());
    this.dead = true;
  }
}

const shaftGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
shaftGeo.translate(0, 0.5, 0);
shaftGeo.rotateX(Math.PI / 2);

/** Super move: a sustained energy beam that tracks slowly. */
export class Beam {
  constructor(game, owner) {
    this.game = game;
    this.owner = owner;
    this.color = owner.auraColor();
    this.dir = owner.dir3.clone();
    this.len = 0;
    this.t = 0;
    this.dur = 1.6;
    this.tick = 0;
    this.hitT = 0;
    this.dead = false;
    const add = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    this.group = new THREE.Group();
    this.outer = new THREE.Mesh(shaftGeo, add(this.color, 0.75));
    this.inner = new THREE.Mesh(shaftGeo, add(0xffffff, 0.95));
    this.group.add(this.outer, this.inner);
    this.head = new THREE.Group();
    const h1 = new THREE.Mesh(blastGeo, add(this.color, 0.8));
    const h2 = new THREE.Mesh(blastGeo, add(0xffffff, 1));
    h2.scale.setScalar(0.55);
    this.head.add(h1, h2);
    this.muzzle = new THREE.Mesh(blastGeo, add(this.color, 0.8));
    game.scene.add(this.group, this.head, this.muzzle);
    game.sfx.beam(this.dur);
  }

  origin(out) {
    const o = this.owner;
    o.joints.hand_l.getWorldPosition(tmpB);
    o.joints.hand_r.getWorldPosition(out);
    return out.add(tmpB).multiplyScalar(0.5).addScaledVector(this.dir, 0.25);
  }

  update(dt) {
    const g = this.game, o = this.owner;
    if (o.state !== 'beam' || this.t >= this.dur) return this.end();
    this.t += dt;
    const origin = this.origin(tmpC);
    const target = o.opponent;
    const tc = target.chest;
    const want = tmpA.subVectors(tc, origin).normalize();
    this.dir.lerp(want, 1 - Math.exp(-0.9 * dt)).normalize();
    this.len = Math.min(this.len + 150 * dt, 120);

    let drawLen = this.len;
    const rel = tmpA.subVectors(tc, origin);
    const along = rel.dot(this.dir);
    if (along > 0 && along < this.len) {
      const perp = rel.addScaledVector(this.dir, -along).length();
      if (perp < 1.5 && target.state !== 'ko' && target.invuln <= 0 && target.state !== 'transform') {
        drawLen = Math.max(0.5, along - 0.6);
        this.tick -= dt;
        if (this.tick <= 0) {
          this.tick = 0.1;
          target.receiveHit({ dmg: 15 * o.dmgMult, stun: 0.3, from: o, kind: 'beam', push: 5 });
        }
        this.hitT = 0.25;
        target.vel.addScaledVector(this.dir, 30 * dt);
        const hp = tmpB.copy(origin).addScaledVector(this.dir, drawLen);
        for (let i = 0; i < 4; i++) g.fx.particles.spawn(hp.x, hp.y, hp.z, rnd(9), rnd(9), rnd(9), i % 2 ? 0xffffff : this.color, 0.9, 0.3, 3);
      }
    }
    if (this.dir.y < -0.02) {
      const tg = (origin.y - g.arena.groundHeight(origin.x, origin.z)) / -this.dir.y;
      if (tg < drawLen) {
        drawLen = tg;
        const gp = tmpB.copy(origin).addScaledVector(this.dir, drawLen);
        if (Math.random() < 0.5) g.fx.dust(gp, 0.6);
      }
    }
    this.hitT -= dt;

    const grow = Math.min(1, this.t / 0.15);
    const fade = this.t > this.dur - 0.2 ? (this.dur - this.t) / 0.2 : 1;
    const pulse = (1 + Math.sin(this.t * 45) * 0.09) * grow * Math.max(0.05, fade);
    this.group.position.copy(origin);
    this.group.lookAt(tmpB.copy(origin).add(this.dir));
    this.outer.scale.set(0.65 * pulse, 0.65 * pulse, drawLen);
    this.inner.scale.set(0.3 * pulse, 0.3 * pulse, drawLen);
    this.head.position.copy(origin).addScaledVector(this.dir, drawLen);
    this.head.scale.setScalar(0.95 * pulse * (1 + Math.sin(this.t * 30) * 0.1));
    this.muzzle.position.copy(origin);
    this.muzzle.scale.setScalar(0.7 * pulse);
    for (let i = 0; i < 3; i++) {
      const s = Math.random() * drawLen;
      const p = tmpB.copy(origin).addScaledVector(this.dir, s);
      g.fx.particles.spawn(p.x + rnd(0.6), p.y + rnd(0.6), p.z + rnd(0.6), rnd(1), rnd(1), rnd(1), this.color, 0.8, 0.25);
    }

    if (!this.finalDone && this.t >= this.dur - 0.06 && this.hitT > 0) {
      this.finalDone = true;
      target.receiveHit({ dmg: 55 * o.dmgMult, knock: true, from: o, kind: 'beam', push: 6 });
      g.fx.shockwave(tmpB.copy(target.chest), this.color, 5);
    }
  }

  end() {
    if (this.dead) return;
    this.dead = true;
    const g = this.game;
    g.scene.remove(this.group, this.head, this.muzzle);
    [this.outer, this.inner, this.muzzle, ...this.head.children].forEach((m) => m.material.dispose());
    if (this.owner.state === 'beam') this.owner.enter('recover', 0.35);
  }
}
