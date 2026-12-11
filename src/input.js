// Touch (virtual joystick + buttons) and keyboard input.
// Produces snapshots: { mx, my, held: {up, down, guard, charge}, pressed: {attack, blast, dash, transform, super} }
//   my = +1 means "toward the opponent" (lock-on movement), mx = +1 strafes right.

const KEYMAP = {
  KeyJ: 'attack', KeyK: 'blast', KeyL: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  KeyH: 'guard', KeyU: 'charge', KeyO: 'transform', KeyI: 'super',
  Space: 'up', KeyC: 'down', KeyE: 'up', KeyQ: 'down',
};
const HOLD = new Set(['up', 'down', 'guard', 'charge']);

export const NULL_INPUT = Object.freeze({ mx: 0, my: 0, held: {}, pressed: {} });

export class Input {
  constructor() {
    this.keys = new Set();
    this.btnHeld = {};
    this.pressed = {};
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.enabled = false;
    this.bindKeyboard();
    this.bindTouch();
  }

  bindKeyboard() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      const a = KEYMAP[e.code];
      if (a) { this.pressed[a] = true; e.preventDefault(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.btnHeld = {}; });
  }

  bindTouch() {
    const zone = document.getElementById('stick-zone');
    const base = document.getElementById('stick-base');
    const knob = document.getElementById('stick-knob');
    const R = 56;
    this.stickEls = { base, knob };

    zone.addEventListener('pointerdown', (e) => {
      if (this.stick.id !== null) return;
      e.preventDefault();
      zone.setPointerCapture(e.pointerId);
      const s = this.stick;
      s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = 0; s.y = 0;
      base.classList.add('active');
      base.style.left = `${e.clientX}px`;
      base.style.top = `${e.clientY}px`;
      knob.style.transform = 'translate(-50%,-50%)';
    });
    zone.addEventListener('pointermove', (e) => {
      const s = this.stick;
      if (e.pointerId !== s.id) return;
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      s.x = dx / R; s.y = dy / R;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const end = (e) => {
      const s = this.stick;
      if (e.pointerId !== s.id) return;
      s.id = null; s.x = 0; s.y = 0;
      base.classList.remove('active');
      base.style.left = ''; base.style.top = '';
      knob.style.transform = 'translate(-50%,-50%)';
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    for (const btn of document.querySelectorAll('[data-btn]')) {
      const a = btn.dataset.btn;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        this.btnHeld[a] = true;
        this.pressed[a] = true;
        btn.classList.add('down');
        if (navigator.vibrate && !HOLD.has(a)) navigator.vibrate(8);
      });
      const up = () => { this.btnHeld[a] = false; btn.classList.remove('down'); };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    }
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  keyHeld(action) {
    for (const [code, a] of Object.entries(KEYMAP)) if (a === action && this.keys.has(code)) return true;
    return false;
  }

  /** Read the current state and clear one-shot presses. */
  snapshot() {
    const k = this.keys;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.stick.id !== null) {
      mx = this.stick.x; my = -this.stick.y;
      const d = Math.hypot(mx, my);
      if (d < 0.18) { mx = 0; my = 0; }
    } else {
      const d = Math.hypot(mx, my);
      if (d > 1) { mx /= d; my /= d; }
    }
    const held = {};
    for (const a of HOLD) held[a] = !!this.btnHeld[a] || this.keyHeld(a);
    const pressed = this.pressed;
    this.pressed = {};
    return { mx, my, held, pressed };
  }
}
