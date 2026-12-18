/*! zs-kit v0.1 — ZeroSparse Standard runtime. MIT. https://zerosparse.com
 *
 * One classic <script> before the game's own scripts. It reads ./zs.json and gives every game
 * the same start screen, auto-start, game-over screen with auto-rematch, saved best, mute,
 * standard keys (P pause, R restart, M mute), gamepad support and messages to the play page.
 *
 * The game calls:
 *   ZS.ready({ start(opts), restart(), menu(), pause(), mute(on), unlock() })   when loaded
 *   ZS.runEnd({ won, score, title, sub })                                       when a run ends
 * Every hook is optional. See ZS-STANDARD.md.
 */
(function () {
  'use strict';
  if (window.ZS) return;
  // ?zs-off gives the original game, untouched (for testing and comparing).
  if (/[?&]zs-off(=|&|$)/.test(location.search)) return;

  var VERSION = '0.1';
  var cfg = null, hooks = {}, el = {}, screen = null;
  var option = null, firstLoad = true, timer = null, timerLeft = 0, timerTotal = 0, timerAction = null;
  var runActive = false, runHadInput = false, lastInput = 0, idleSent = false, unlocked = false;
  var hostNext = false, readyCalled = false, cfgLoaded = false;
  var muted = read('zs:muted') === '1';
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  var embedded = window.parent !== window;

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function call(name, arg) { try { if (typeof hooks[name] === 'function') return hooks[name](arg); } catch (e) { console.error('[zs] hook ' + name, e); } }
  function post(type, data) {
    if (!embedded) return;
    var msg = { zs: 1, v: VERSION, type: type, game: cfg && cfg.id };
    for (var k in data) msg[k] = data[k];
    try { window.parent.postMessage(msg, '*'); } catch (e) {}
  }
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // ------------------------------------------------------------------ styles
  var CSS = [
    '#zs{position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;font-family:system-ui,"Segoe UI",sans-serif;color:#f3f6ff;',
    'background:radial-gradient(ellipse at center,rgba(8,10,20,.55),rgba(8,10,20,.88));padding:calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));',
    'touch-action:manipulation;user-select:none;-webkit-user-select:none}',
    '#zs.open{display:flex;animation:zs-in .45s ease-out}',
    '@keyframes zs-in{from{opacity:0}to{opacity:1}}',
    '@media (prefers-reduced-motion:reduce){#zs.open{animation:none}}',
    '@media (max-width:380px){#zs .zs-row{gap:6px}#zs .zs-row button{padding:8px 11px;letter-spacing:0}}',
    '#zs .zs-card{width:min(560px,100%);max-height:100%;overflow:auto;text-align:center}',
    '#zs h1{margin:0 0 6px;font-size:clamp(28px,7vmin,56px);letter-spacing:2px;line-height:1.05;text-shadow:0 3px 14px #000}',
    '#zs h1.win{color:var(--zs-accent)}#zs h1.lose{color:#ff6a5a}',
    '#zs .zs-goal,#zs .zs-sub{margin:0 auto 14px;max-width:44ch;font-size:clamp(14px,3.4vmin,18px);color:#c9d2ea;line-height:1.35}',
    '#zs .zs-best{margin:-4px 0 14px;font-size:15px;color:var(--zs-accent);font-weight:700;letter-spacing:.5px}',
    '#zs .zs-row{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;margin:8px 0}',
    '#zs button{font:inherit;color:inherit;cursor:pointer;border:2px solid #ffffff40;background:#141a30d9;border-radius:12px;padding:10px 18px;font-weight:700;letter-spacing:1px;min-height:44px}',
    '#zs button.sel{border-color:var(--zs-accent)}',
    '#zs button:focus-visible{outline:3px solid #fff;outline-offset:2px}',
    '#zs .zs-play{position:relative;width:96px;height:96px;border-radius:50%;padding:0;border:none;background:var(--zs-accent);color:#111;font-size:38px;display:grid;place-items:center;box-shadow:0 6px 24px #0008}',
    '#zs .zs-play svg{position:absolute;inset:-7px;width:110px;height:110px;transform:rotate(-90deg);pointer-events:none}',
    '#zs .zs-play circle{fill:none;stroke:#fff;stroke-width:4;stroke-linecap:round}',
    '#zs .zs-count{font-size:13px;color:#9aa6c4;min-height:18px;margin-top:6px}',
    '#zs .zs-link{background:none;border:none;color:#9aa6c4;text-decoration:underline;font-weight:400;padding:6px;min-height:0}',
    '#zs table{margin:6px auto 0;border-collapse:collapse;font-size:13px;color:#dfe5f5}',
    '#zs td{padding:3px 10px;text-align:left}#zs td:first-child{color:#9aa6c4;text-align:right}',
    '#zs .zs-mute{position:absolute;top:calc(10px + env(safe-area-inset-top));right:calc(10px + env(safe-area-inset-right));width:44px;height:44px;padding:0;border-radius:50%;font-size:20px}',
    '@media (max-height:430px){#zs h1{font-size:30px}#zs .zs-goal,#zs .zs-sub{margin-bottom:8px}#zs .zs-play{width:76px;height:76px;font-size:30px}#zs .zs-play svg{width:90px;height:90px}}'
  ].join('');

  // ------------------------------------------------------------------ DOM
  function build() {
    var st = h('style'); st.textContent = CSS; document.head.appendChild(st);
    var root = h('div'); root.id = 'zs';
    root.style.setProperty('--zs-accent', cfg.accent || '#ffc61a');
    root.setAttribute('role', 'dialog');
    var card = h('div', 'zs-card');
    el.title = h('h1');
    el.text = h('p', 'zs-goal');
    el.best = h('p', 'zs-best');
    el.options = h('div', 'zs-row');
    el.playRow = h('div', 'zs-row');
    el.play = h('button', 'zs-play');
    el.play.setAttribute('aria-label', 'Play');
    el.play.innerHTML = '<svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="51"/></svg><span>▶</span>';
    el.ring = el.play.querySelector('circle');
    el.playRow.appendChild(el.play);
    el.count = h('div', 'zs-count');
    el.actions = h('div', 'zs-row');
    el.howBtn = h('button', 'zs-link', 'How to play');
    el.how = h('div'); el.how.hidden = true;
    el.mute = h('button', 'zs-mute');
    el.mute.setAttribute('aria-label', 'Sound on or off');
    [el.title, el.text, el.best, el.options, el.playRow, el.count, el.actions, el.howBtn, el.how].forEach(function (n) { card.appendChild(n); });
    root.appendChild(card); root.appendChild(el.mute);
    document.body.appendChild(root);
    el.root = root;

    el.play.addEventListener('click', function (e) { e.stopPropagation(); confirm(true); });
    el.howBtn.addEventListener('click', function (e) { e.stopPropagation(); stopTimer(); el.how.hidden = !el.how.hidden; });
    el.mute.addEventListener('click', function (e) { e.stopPropagation(); setMute(!muted); });
    root.addEventListener('pointerdown', function (e) {
      // A tap on the empty background starts the countdown's action at once.
      if (e.target === root || e.target === card) { e.preventDefault(); confirm(true); }
    });
    buildHowTo();
    paintMute();
  }

  function buildHowTo() {
    var rows = cfg.controls || [];
    if (!rows.length) { el.howBtn.hidden = true; return; }
    var t = h('table');
    rows.forEach(function (r) {
      var tr = h('tr');
      tr.appendChild(h('td', '', r.label));
      tr.appendChild(h('td', '', coarse ? (r.touch || r.keys) : (r.keys || r.touch)));
      t.appendChild(tr);
    });
    el.how.appendChild(t);
    if (!coarse) {
      var p = h('p', 'zs-sub', 'P pause · R restart · M sound · gamepad works too');
      p.style.margin = '8px 0 0'; p.style.fontSize = '12px';
      el.how.appendChild(p);
    }
  }

  function paintMute() { el.mute.textContent = muted ? '🔇' : '🔊'; }
  function setMute(on) {
    muted = !!on; write('zs:muted', muted ? '1' : '0');
    if (el.mute) paintMute();
    call('mute', muted);
  }

  // ------------------------------------------------------------------ options (e.g. difficulty)
  function choices() { return (cfg.options && cfg.options.choices) || []; }
  function paintOptions(show) {
    el.options.textContent = '';
    var list = choices();
    if (!show || !list.length) return;
    list.forEach(function (c) {
      var b = h('button', c[0] === option ? 'sel' : '', c[1]);
      b.addEventListener('click', function (e) { e.stopPropagation(); option = c[0]; write('zs:' + cfg.id + ':opt', option); confirm(true); });
      el.options.appendChild(b);
    });
  }
  function moveOption(d) {
    var list = choices(); if (!list.length || screen !== 'start') return;
    var i = list.findIndex(function (c) { return c[0] === option; });
    option = list[(i + d + list.length) % list.length][0];
    write('zs:' + cfg.id + ':opt', option);
    stopTimer(); paintOptions(true);
  }

  // ------------------------------------------------------------------ countdown ring
  function startTimer(seconds, action, label) {
    stopTimer();
    if (!seconds) return;
    timerTotal = timerLeft = seconds; timerAction = action;
    var circ = 2 * Math.PI * 51;
    el.ring.style.strokeDasharray = circ;
    var last = performance.now();
    function tick(now) {
      if (!timerAction) return;
      var dt = (now - last) / 1000; last = now;
      if (!document.hidden && !blockedByOrientation()) timerLeft -= dt;
      el.ring.style.strokeDashoffset = reduceMotion ? 0 : circ * (1 - Math.max(0, timerLeft) / timerTotal);
      el.count.textContent = label + ' in ' + Math.max(1, Math.ceil(timerLeft)) + '…';
      if (timerLeft <= 0) { var a = timerAction; stopTimer(); a(false); return; }
      timer = requestAnimationFrame(tick);
    }
    timer = requestAnimationFrame(tick);
  }
  function stopTimer() {
    if (timer) cancelAnimationFrame(timer);
    timer = null; timerAction = null;
    if (el.ring) el.ring.style.strokeDasharray = '0 999';
    if (el.count) el.count.textContent = '';
  }
  function blockedByOrientation() {
    return cfg.orientation === 'landscape' && coarse && innerHeight > innerWidth;
  }

  // ------------------------------------------------------------------ screens
  function open(name) {
    screen = name;
    el.root.classList.add('open');
    el.how.hidden = true;
  }
  function close() {
    screen = null; stopTimer();
    el.root.classList.remove('open');
  }

  function showStart(auto) {
    open('start');
    el.title.className = ''; el.title.textContent = cfg.title || document.title;
    el.text.className = 'zs-goal'; el.text.textContent = cfg.goal || '';
    var b = bestText(); el.best.textContent = b; el.best.hidden = !b;
    paintOptions(true);
    el.actions.textContent = '';
    if (auto && cfg.autostart && !document.hidden) startTimer(cfg.autostart, begin, 'Starting');
  }

  function begin(gesture) {
    close();
    runActive = true; runHadInput = !!gesture; lastInput = performance.now(); idleSent = false;
    var opts = { auto: !gesture, gesture: !!gesture };
    if (cfg.options) opts[cfg.options.name || 'option'] = option;
    call('start', opts);
    post('run-start', { option: option, auto: !gesture });
  }

  function showOver(r) {
    open('over');
    el.title.className = r.won === true ? 'win' : r.won === false ? 'lose' : '';
    el.title.textContent = r.title || (r.won === true ? 'You win!' : r.won === false ? 'Game over' : 'Finished');
    el.text.className = 'zs-sub'; el.text.textContent = r.sub || '';
    var b = bestText(r); el.best.textContent = b; el.best.hidden = !b;
    paintOptions(false);
    el.actions.textContent = '';
    var menu = h('button', '', 'Menu');
    menu.addEventListener('click', function (e) { e.stopPropagation(); toMenu(); });
    el.actions.appendChild(menu);
    if (hostNext) {
      var next = h('button', '', 'Play next ▸');
      next.addEventListener('click', function (e) { e.stopPropagation(); stopTimer(); post('next', {}); });
      el.actions.appendChild(next);
    }
    // Rematch on its own only if the player was actually playing; an unattended tab goes back to the menu.
    if (runHadInput) startTimer(cfg.autorestart || 0, rematch, 'Again');
    else setTimeout(function () { if (screen === 'over') toMenu(); }, 8000);
  }

  function rematch(gesture) {
    close();
    runActive = true; runHadInput = !!gesture; lastInput = performance.now(); idleSent = false;
    if (hooks.restart) call('restart'); else { var o = { auto: !gesture, gesture: !!gesture }; if (cfg.options) o[cfg.options.name || 'option'] = option; call('start', o); }
    post('run-start', { option: option, auto: !gesture, again: true });
  }

  function toMenu() {
    stopTimer(); runActive = false;
    call('menu');
    showStart(false);
  }

  function confirm(gesture) {
    if (screen === 'start') { stopTimer(); begin(gesture); }
    else if (screen === 'over') { stopTimer(); rematch(gesture); }
  }

  // ------------------------------------------------------------------ best score
  function bestKey() { return 'zs:' + cfg.id + ':best'; }
  function bestText(r) {
    var s = cfg.score || {};
    var best = +read(bestKey()) || 0;
    if (r) {
      if (s.mode === 'streak') {
        var cur = r.won ? (+read('zs:' + cfg.id + ':streak') || 0) + 1 : 0;
        write('zs:' + cfg.id + ':streak', String(cur));
        if (cur > best) { best = cur; write(bestKey(), String(best)); }
        return (s.label || 'Streak') + ': ' + cur + (best ? '   ·   Best: ' + best : '');
      }
      if (typeof r.score === 'number') {
        var higher = s.better !== 'lower';
        var isBest = !read(bestKey()) || (higher ? r.score > best : r.score < best);
        if (isBest) { best = r.score; write(bestKey(), String(best)); }
        return (s.label || 'Score') + ': ' + r.score + (isBest ? '   ·   New best!' : '   ·   Best: ' + best);
      }
      return '';
    }
    return best ? 'Best ' + (s.mode === 'streak' ? (s.label || 'streak').toLowerCase() : (s.label || 'score').toLowerCase()) + ': ' + best : '';
  }

  // ------------------------------------------------------------------ input: standard keys + activity
  function noteInput() {
    lastInput = performance.now();
    if (runActive) runHadInput = true;
    if (!unlocked) { unlocked = true; call('unlock'); }
  }

  addEventListener('keydown', function (e) {
    noteInput();
    if (!cfg) return;
    if (screen) {
      // The kit's screen is open: it owns the keyboard.
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ' || e.code === 'NumpadEnter') confirm(true);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') moveOption(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') moveOption(1);
      else if (e.code === 'KeyM') setMute(!muted);
      else if (e.code === 'Escape' && screen === 'over') toMenu();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyP') { call('pause'); e.preventDefault(); }
    else if (e.code === 'KeyR' && runActive) { rematch(true); e.preventDefault(); }
    else if (e.code === 'KeyM') { setMute(!muted); e.preventDefault(); }
  }, true);
  addEventListener('pointerdown', noteInput, true);
  addEventListener('touchstart', noteInput, { capture: true, passive: true });

  // Idle: tell the play page when a player stops during a run.
  setInterval(function () {
    if (runActive && !screen && !idleSent && performance.now() - lastInput > 30000) { idleSent = true; post('idle', {}); }
  }, 2000);

  // ------------------------------------------------------------------ gamepad → the game's own keys
  var pads = false, padPrev = {}, axisPrev = {};
  function key(type, code) {
    var k = code.indexOf('Key') === 0 ? code.slice(3).toLowerCase() : code === 'Space' ? ' ' : code;
    window.dispatchEvent(new KeyboardEvent(type, { code: code, key: k, bubbles: true, cancelable: true }));
  }
  function padLoop() {
    if (!pads) return;
    var gp = navigator.getGamepads ? navigator.getGamepads() : [];
    var map = (cfg && cfg.gamepad && cfg.gamepad.buttons) || {};
    for (var g = 0; g < gp.length; g++) {
      var p = gp[g]; if (!p) continue;
      for (var i = 0; i < p.buttons.length; i++) {
        var down = p.buttons[i].pressed, id = g + ':' + i;
        if (down === !!padPrev[id]) continue;
        padPrev[id] = down;
        if (down) noteInput();
        if (screen) {
          if (!down) continue;
          if (i === 0 || i === 9) confirm(true);
          else if (i === 14) moveOption(-1);
          else if (i === 15) moveOption(1);
          else if (i === 1 && screen === 'over') toMenu();
          continue;
        }
        if (i === 9) { if (down) call('pause'); continue; }
        if (i === 8) { if (down && runActive) rematch(true); continue; }
        var code = map[i] || ({ 12: 'KeyW', 13: 'KeyS', 14: 'KeyA', 15: 'KeyD' })[i];
        if (code) key(down ? 'keydown' : 'keyup', code);
      }
      // Left stick → W A S D (the Standard's move keys).
      var ax = p.axes[0] || 0, ay = p.axes[1] || 0, dz = 0.4;
      var want = { KeyA: ax < -dz, KeyD: ax > dz, KeyW: ay < -dz, KeyS: ay > dz };
      for (var c in want) {
        var aid = g + ':' + c;
        if (want[c] === !!axisPrev[aid]) continue;
        axisPrev[aid] = want[c];
        if (want[c]) noteInput();
        if (screen) { if (want[c] && (c === 'KeyA' || c === 'KeyD')) moveOption(c === 'KeyA' ? -1 : 1); continue; }
        key(want[c] ? 'keydown' : 'keyup', c);
      }
    }
    requestAnimationFrame(padLoop);
  }
  addEventListener('gamepadconnected', function () { if (!pads) { pads = true; requestAnimationFrame(padLoop); } });

  // ------------------------------------------------------------------ play page messages
  addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.zs !== 1 || e.source !== window.parent) return;
    if (!/^https:\/\/([a-z0-9-]+\.)?zerosparse\.com$|^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(e.origin)) return;
    if (d.type === 'host') hostNext = !!d.next;
    else if (d.type === 'pause' && runActive && !screen) call('pause', true);
    else if (d.type === 'mute') setMute(!!d.on);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && runActive && !screen) call('pause', true);
  });

  // ------------------------------------------------------------------ public API
  function whenReady() {
    if (!cfgLoaded || !readyCalled) return;
    build();
    var saved = read('zs:' + cfg.id + ':opt');
    var list = choices();
    option = list.some(function (c) { return c[0] === saved; }) ? saved : (cfg.options && cfg.options.default) || (list[0] && list[0][0]) || null;
    call('mute', muted);
    showStart(firstLoad);
    firstLoad = false;
    post('ready', {});
  }

  window.ZS = {
    version: VERSION,
    ready: function (hk) { hooks = hk || {}; readyCalled = true; whenReady(); },
    runEnd: function (r) {
      if (!el.root) return;
      runActive = false;
      r = r || {};
      post('run-end', { won: r.won, score: r.score });
      showOver(r);
    },
    get muted() { return muted; },
    get open() { return !!screen; },
    get config() { return cfg; }
  };

  fetch('zs.json', { cache: 'no-cache' })
    .then(function (res) { return res.json(); })
    .then(function (j) { cfg = j; })
    .catch(function (e) { console.warn('[zs] no zs.json, using defaults', e); cfg = { id: location.hostname || 'game' }; })
    .then(function () { cfgLoaded = true; whenReady(); });
})();
