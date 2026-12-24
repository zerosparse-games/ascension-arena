import * as THREE from 'three';
import { Fighter, PALETTES } from './fighter.js';
import { Effects, KiBlast, Beam } from './effects.js';
import { Input, NULL_INPUT } from './input.js';
import { AI } from './ai.js';
import { buildArena, LAYERS } from './arena.js';
import { Sfx } from './sfx.js';

const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const lowSpec = isTouch || params.has('low');
const $ = (id) => document.getElementById(id);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/**
 * Optional: a Blockbench/Meshy model replaces the procedural mannequin.
 * Set "fighterModel" in assets/config.json (e.g. "assets/fighter.glb"), or pass ?model=path.glb
 */
async function loadTemplate() {
  if (params.has('procedural')) return null;
  try {
    let path = params.get('model');
    if (!path) {
      const cfg = await (await fetch('assets/config.json', { cache: 'no-cache' })).json();
      path = cfg.fighterModel;
    }
    if (!path) return null;
    // Loaded only when a custom model is set, so the default game skips this download.
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(path);
    console.info(`[game] using fighter model ${path}`);
    return gltf.scene;
  } catch (e) {
    console.warn('[game] could not load custom fighter model, using procedural mannequin', e);
    return null;
  }
}

class Game {
  constructor() {
    this.canvas = $('game');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !lowSpec || devicePixelRatio < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, lowSpec ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2500);
    this.camera.position.set(0, 3, -12);
    this.camLook = new THREE.Vector3(0, 1, 0);
    this.arena = buildArena(this.scene, { lowSpec });
    this.fx = new Effects(this.scene);
    this.sfx = new Sfx();
    this.input = new Input();
    this.projectiles = [];
    this.beams = [];

    this.state = 'menu';
    this.timeScale = 1;
    this.hitstopT = 0;
    this.shakeAmt = 0;
    this.paused = false;
    this.difficulty = 'normal';

    addEventListener('resize', () => this.resize());
    this.resize();
  }

  async init() {
    const template = await loadTemplate();
    this.p1 = new Fighter(this, { palette: PALETTES.hero, name: 'YOU', template });
    this.p2 = new Fighter(this, { palette: PALETTES.rival, name: 'RIVAL', template });
    this.p1.opponent = this.p2;
    this.p2.opponent = this.p1;
    this.bindUi();
    this.startMatch({ demo: true });
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.frame());
    document.body.classList.add('ready');
    if (!lowSpec) this.addBloom().catch((e) => console.warn('[game] no bloom', e));
    if (window.ZS) this.bindZs();
    if (params.has('autostart')) this.startMatch({ demo: params.get('autostart') === 'demo', difficulty: params.get('difficulty') || 'normal' });
  }

  /** Neon glow for computers. The game already looks right without it, so phones and slow machines skip it. */
  async addBloom() {
    const at = 'three/addons/postprocessing/';
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(
      ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => import(`${at}${n}.js`)));
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, target);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(this.scene, this.camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.38, 0.5, 0.55));
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.slow = { frames: 0, time: 0 };
  }

  draw(rdt) {
    if (!this.composer) return this.renderer.render(this.scene, this.camera);
    this.composer.render(rdt);
    // Turn the glow off if this computer can't keep up (under 40 frames a second for 3 seconds)
    const s = this.slow;
    s.frames++; s.time += rdt;
    if (s.time < 3) return;
    if (s.frames / s.time < 40 && !params.has('bloom')) {
      this.composer.dispose();
      this.composer = null;
      console.info('[game] glow turned off to keep the game smooth');
    }
    s.frames = s.time = 0;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 78 : 62;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(w, h);
    this.fx.particles.setViewportHeight(h * this.renderer.getPixelRatio());
    const s = Math.min(1.15, Math.max(0.65, Math.min(h / 420, w / 760)));
    document.documentElement.style.setProperty('--ui', s.toFixed(3));
    $('rotate-hint').classList.toggle('show', isTouch && h > w);
  }

  // ------------------------------------------------------------ UI

  bindUi() {
    for (const b of document.querySelectorAll('[data-diff]')) {
      b.addEventListener('click', () => {
        this.sfx.unlock();
        this.requestFullscreen();
        this.startMatch({ difficulty: b.dataset.diff });
      });
    }
    $('btn-rematch').addEventListener('click', () => { this.sfx.unlock(); this.startMatch({ difficulty: this.difficulty }); });
    $('btn-menu').addEventListener('click', () => this.showMenu());
    $('pause-btn').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.togglePause(); });
    $('btn-resume').addEventListener('click', () => this.togglePause(false));
    $('btn-quit').addEventListener('click', () => { this.togglePause(false); this.showMenu(); });
    $('btn-howto').addEventListener('click', () => $('howto').classList.toggle('open'));
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.demo) this.togglePause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.demo && this.state !== 'menu') this.togglePause(true);
    });
    document.body.classList.toggle('touch', isTouch);
  }

  // ZeroSparse Standard (zs-kit): its start and game-over screens replace the menu and result panels.
  bindZs() {
    ZS.ready({
      start: (o) => {
        if (o.gesture) { this.sfx.unlock(); this.requestFullscreen(); }
        this.startMatch({ difficulty: o.difficulty || 'normal' });
      },
      restart: () => this.startMatch({ difficulty: this.difficulty }),
      menu: () => this.showMenu(),
      pause: (force) => { if (!this.demo) this.togglePause(force); },
      mute: (on) => { this.sfx.muted = on; },
      unlock: () => this.sfx.unlock(),
    });
  }

  requestFullscreen() {
    if (!isTouch) return;
    const el = document.documentElement;
    const fn = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fn && !document.fullscreenElement) {
      Promise.resolve(fn.call(el, { navigationUI: 'hide' })).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    }
  }

  showMenu() {
    $('result').classList.remove('open');
    this.startMatch({ demo: true });
  }

  togglePause(force) {
    if (this.demo) return;
    this.paused = force ?? !this.paused;
    $('pause').classList.toggle('open', this.paused);
  }

  banner(text, cls = '', dur = 1.2) {
    const b = $('banner');
    b.textContent = text;
    b.className = `show ${cls}`;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => { b.className = ''; }, dur * 1000);
  }

  toast(text) {
    if (this.demo) return;
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), 1100);
  }

  flash(color = '#fff', strength = 0.85) {
    const f = $('flash');
    f.style.transition = 'none';
    f.style.background = color;
    f.style.opacity = strength;
    requestAnimationFrame(() => {
      f.style.transition = 'opacity 0.45s ease-out';
      f.style.opacity = 0;
    });
  }

  // ------------------------------------------------------------ match flow

  startMatch({ demo = false, difficulty = 'normal' } = {}) {
    this.demo = demo;
    this.difficulty = difficulty;
    this.paused = false;
    $('pause').classList.remove('open');
    $('result').classList.remove('open');
    $('menu').classList.toggle('open', demo && !window.ZS);
    $('hud').classList.toggle('hidden', demo);
    $('controls').classList.toggle('hidden', demo || !isTouch);
    this.ctrl1 = demo ? new AI(this.p1, 'normal') : this.input;
    this.ctrl2 = new AI(this.p2, demo ? 'normal' : difficulty);
    this.wins = [0, 0];
    this.round = 1;
    this.startRound();
  }

  startRound() {
    for (const p of [...this.projectiles, ...this.beams]) p.dead || (p.explode ? p.explode() : p.end());
    this.projectiles = [];
    this.beams = [];
    this.p1.reset(new THREE.Vector3(0, 0, -7), 0);
    this.p2.reset(new THREE.Vector3(0, 0, 7), Math.PI);
    this.timer = 99;
    this.timeScale = 1;
    this.state = 'intro';
    this.stateT = 0;
    this.input.snapshot();
    this.renderRounds();
    if (!this.demo) this.banner(`ROUND ${this.round}`, 'round', 1.1);
    this.camera.position.set(4, 2.5, -14);
  }

  onKO(f) {
    if (this.state !== 'fight') return;
    this.state = 'ko';
    this.stateT = 0;
    this.timeScale = 0.3;
    this.sfx.ko();
    this.flash('#fff', 0.7);
    if (!this.demo) this.banner('K.O.', 'ko', 2.2);
  }

  endRound(winner) {
    if (winner) this.wins[winner === this.p1 ? 0 : 1]++;
    this.renderRounds();
    const matchOver = this.wins[0] >= 2 || this.wins[1] >= 2;
    if (!matchOver) {
      this.round++;
      this.startRound();
      return;
    }
    if (this.demo) { this.startMatch({ demo: true }); return; }
    this.state = 'matchEnd';
    this.stateT = 0;
    const won = this.wins[0] > this.wins[1];
    $('result-title').textContent = won ? 'VICTORY' : 'DEFEAT';
    $('result-title').className = won ? 'win' : 'lose';
    $('result-sub').textContent = `${this.wins[0]} – ${this.wins[1]} vs ${this.difficulty.toUpperCase()} CPU`;
    if (window.ZS) {
      const sub = $('result-sub').textContent;
      setTimeout(() => ZS.runEnd({ won, title: won ? 'VICTORY' : 'DEFEAT', sub }), 900);
      return;
    }
    setTimeout(() => $('result').classList.add('open'), 900);
  }

  onVanish(f) {
    if (f === this.p1 && !this.demo) this.toast('VANISH!');
  }

  hitstop(t) { this.hitstopT = Math.max(this.hitstopT, t); }
  shake(a) { this.shakeAmt = Math.min(1.2, this.shakeAmt + a); }

  spawnBlast(owner, hand) {
    const origin = hand.getWorldPosition(new THREE.Vector3());
    const dir = tmp.subVectors(owner.opponent.chest, origin).normalize();
    this.projectiles.push(new KiBlast(this, owner, origin, dir));
    this.sfx.blast();
  }

  spawnBeam(owner) {
    this.beams.push(new Beam(this, owner));
    this.shake(0.3);
  }

  // ------------------------------------------------------------ loop

  frame() {
    const rdt = Math.min(this.clock.getDelta(), 1 / 20);
    if (this.paused) { this.draw(rdt); return; }
    let dt = rdt * this.timeScale;
    if (this.hitstopT > 0) { this.hitstopT -= rdt; dt = 0; }
    this.stateT += rdt;

    const fighting = this.state === 'fight';
    if (fighting && dt === 0) { this.draw(rdt); return; }
    const in1 = fighting ? (this.demo ? this.ctrl1.snapshot(dt) : this.input.snapshot()) : (this.input.snapshot(), NULL_INPUT);
    const in2 = fighting ? this.ctrl2.snapshot(dt) : NULL_INPUT;

    if (dt > 0) {
      this.p1.update(dt, in1);
      this.p2.update(dt, in2);
      for (const p of this.projectiles) p.update(dt);
      for (const b of this.beams) b.update(dt);
      this.projectiles = this.projectiles.filter((p) => !p.dead);
      this.beams = this.beams.filter((b) => !b.dead);
    }
    this.fx.update(dt || rdt * 0.05);

    switch (this.state) {
      case 'intro':
        if (this.stateT > (this.demo ? 0.3 : 1.3)) {
          this.state = 'fight';
          this.stateT = 0;
          if (!this.demo) this.banner('FIGHT!', 'fight', 0.9);
        }
        break;
      case 'fight':
        if (!this.demo) {
          this.timer -= dt;
          if (this.timer <= 0) {
            this.timer = 0;
            this.state = 'ko';
            this.stateT = 0;
            this.banner('TIME!', 'ko', 2);
          }
        }
        break;
      case 'ko':
        if (this.stateT > 1.2) this.timeScale = 1;
        if (this.stateT > 3) {
          const a = this.p1.hp / this.p1.maxHp, b = this.p2.hp / this.p2.maxHp;
          const winner = a === b ? null : a > b ? this.p1 : this.p2;
          if (winner) winner.enter('win');
          this.state = 'roundEnd';
          this.stateT = 0;
          if (!this.demo) this.banner(winner === this.p1 ? 'YOU WIN' : winner ? 'YOU LOSE' : 'DRAW', winner === this.p1 ? 'win' : 'lose', 1.8);
        }
        break;
      case 'roundEnd':
        if (this.stateT > (this.demo ? 1.5 : 2.2)) this.endRound(this.p1.hp > this.p2.hp ? this.p1 : this.p2.hp > this.p1.hp ? this.p2 : null);
        break;
    }

    this.updateCamera(rdt);
    this.arena.update(rdt, this.p1, this.p2);
    this.updateHud(rdt);
    this.draw(rdt);
  }

  updateCamera(dt) {
    const me = this.p1, op = this.p2;
    const a = tmp.copy(me.chest), b = tmp2.copy(op.chest);
    const fwd = me.fwd;
    const right = me.right;
    const dist = a.distanceTo(b);
    const dy = b.y - a.y;
    const back = 4.4 + Math.min(dist, 30) * .035 + Math.abs(dy) * .65;
    const want = new THREE.Vector3()
      .copy(a)
      .addScaledVector(fwd, -back)
      .addScaledVector(right, 2.35 + Math.abs(dy) * .3);
    want.y += 1.35 - THREE.MathUtils.clamp(dy * .22, -1, 3);
    if (this.demo) {
      // Slow orbit in the menu background
      const t = performance.now() * 0.00012;
      const mid = a.clone().lerp(b, 0.5);
      want.set(mid.x + Math.cos(t) * 8.5, Math.max(mid.y + 1.8, 2), mid.z + Math.sin(t) * 8.5);
      this.camLookTarget = mid;
    }
    want.y = Math.max(want.y, this.arena.groundHeight(want.x, want.z) + 0.5);
    this.camera.position.lerp(want, 1 - Math.exp(-10 * dt));
    const look = this.demo ? this.camLookTarget : a.clone().lerp(b, .5);
    this.camLook.lerp(look, 1 - Math.exp(-10 * dt));
    this.camera.lookAt(this.camLook);
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.rotation.z += (Math.random() - 0.5) * s * 0.08;
      this.shakeAmt *= Math.exp(-7 * dt);
    }
  }

  // ------------------------------------------------------------ HUD

  renderRounds() {
    for (const [i, id] of [[0, 'p1-rounds'], [1, 'p2-rounds']]) {
      $(id).innerHTML = [0, 1].map((k) => `<i class="${k < this.wins[i] ? 'on' : ''}"></i>`).join('');
    }
  }

  updateHud(dt) {
    if (this.demo) return;
    for (const [f, k] of [[this.p1, 'p1'], [this.p2, 'p2']]) {
      const hp = Math.max(0, f.hp / f.maxHp);
      f.hudLag = f.hudLag === undefined ? hp : f.hudLag > hp ? Math.max(hp, f.hudLag - dt * 0.35) : hp;
      $(`${k}-hp`).style.transform = `scaleX(${hp})`;
      $(`${k}-hplag`).style.transform = `scaleX(${f.hudLag})`;
      $(`${k}-ki`).style.transform = `scaleX(${f.ki / 100})`;
      const lvl = $(`${k}-lvl`);
      if (lvl.dataset.l !== String(f.level)) {
        lvl.dataset.l = f.level;
        lvl.textContent = LAYERS[f.level];
        lvl.style.color = ['', '#8ae9ff', '#ffda78', '#decaff'][f.level];
      }
      $(`${k}-ki`).classList.toggle('ready', f.ki >= 40);
    }
    $('timer').textContent = Math.ceil(this.timer);
    $('p1-alt').textContent = `ALT ${Math.round(this.p1.pos.y)}m · ${Math.round(this.p1.dist ?? 0)}m`;
    const kiOk = this.p1.ki;
    document.querySelector('.b-up').disabled = !!this.p1.jump || this.p1.level === LAYERS.length - 1;
    document.querySelector('.b-down').disabled = !!this.p1.jump || this.p1.level === 0;
    $('controls').querySelector('.b-super').classList.toggle('ready', kiOk >= 40);
  }
}

const game = new Game();
window.__game = game;
game.init().catch((e) => {
  console.error(e);
  $('loading').textContent = `Failed to start: ${e.message}`;
});
