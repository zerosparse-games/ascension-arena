import * as THREE from 'three';
import { warriorPanorama } from './warriors.js';

export const LAYERS = ['THE GRID', 'LAYER 1', 'LAYER 2', 'LAYER 3'];
export const STEP = 6;
export const LIMIT = 27;

const HALF = 28;
const CYAN = 0x28e6ff, ORANGE = 0xff8a2a;

function canvasTexture(size, draw, repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  if (repeat) map.repeat.set(repeat, repeat);
  map.anisotropy = 8;
  return map;
}

// One glowing floor tile. Mipmaps keep the distant lines from shimmering.
const gridTile = (repeat, { fill = '#000', line = '#fff', inner = true } = {}) => canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = line;
  for (const [w, a] of [[26, 0.08], [14, 0.16], [5, 1]]) {
    ctx.globalAlpha = a; ctx.lineWidth = w;
    ctx.strokeRect(0, 0, s, s);
  }
  if (inner) {
    ctx.globalAlpha = 0.16; ctx.lineWidth = 2;
    for (let i = 128; i < s; i += 128) { ctx.strokeRect(i, -9, 0.01, s + 18); ctx.strokeRect(-9, i, s + 18, 0.01); }
    ctx.globalAlpha = 0.5; ctx.fillStyle = line;
    for (const x of [128, 384]) for (const y of [128, 384]) ctx.fillRect(x - 5, y - 5, 10, 10);
  }
}, repeat);

const skyFrag = /* glsl */`
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vDir);
    float h = abs(d.y);
    vec3 col = mix(vec3(0.02, 0.17, 0.27), vec3(0.008, 0.018, 0.05), smoothstep(0.0, 0.45, h));
    col += vec3(0.02, 0.05, 0.09) * smoothstep(0.9, 1.0, h);
    // sparse points of light
    vec2 uv = vec2(atan(d.z, d.x) * 28.0, d.y * 60.0), id = floor(uv), f = fract(uv) - 0.5;
    float on = step(0.955, hash(id)) * smoothstep(0.35, 0.6, h);
    col += vec3(0.5, 0.9, 1.0) * on * smoothstep(0.12, 0.0, length(f)) * 0.8;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export function buildArena(scene, { lowSpec = false } = {}) {
  scene.background = new THREE.Color(0x02060f);
  const glow = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({
    color, opacity, transparent: opacity < 1, toneMapped: false, depthWrite: opacity >= 1, ...extra,
  });
  const add = (geo, mat, y = 0, order = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const flat = (geo) => geo.rotateX(-Math.PI / 2);

  // ---------------------------------------------------------------- the world around the arena
  add(new THREE.SphereGeometry(900, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: skyFrag,
  }), 0, -10);

  // Eighteen giant warriors in a full circle, and their reflection below.
  const pano = new THREE.CanvasTexture(warriorPanorama(lowSpec ? 2048 : 4096));
  pano.colorSpace = THREE.SRGBColorSpace;
  pano.wrapS = THREE.RepeatWrapping;
  pano.repeat.set(-3, 1); // seen from inside, so flip it back
  pano.anisotropy = 4;
  const R = 130, H = (Math.PI * 2 * R) / 3 / 4, ringGeo = new THREE.CylinderGeometry(R, R, H, 96, 1, true);
  const ringMat = glow(0xffffff, 0.999, { map: pano, side: THREE.BackSide });
  add(ringGeo, ringMat, H / 2 - 4, -8);
  const mirrorMat = glow(0x6f8794, 0.999, { map: pano, side: THREE.BackSide });
  add(ringGeo, mirrorMat, -H / 2 - 4, -9).scale.y = -1;

  // Dark glass sea with a wide grid, under the platform
  const sea = gridTile(60, { inner: false });
  add(flat(new THREE.CircleGeometry(R, 64)), glow(0x0b5f80, 0.55, { map: sea, blending: THREE.AdditiveBlending }), -4, -7);

  // ---------------------------------------------------------------- the platform
  const lines = gridTile(14);
  const floor = add(flat(new THREE.PlaneGeometry(HALF * 2, HALF * 2)), new THREE.MeshLambertMaterial({
    color: 0x0a1420, transparent: true, opacity: 0.74,
    emissive: 0x1a9fc4, emissiveMap: lines, emissiveIntensity: 0.75,
  }), 0, -5);
  floor.receiveShadow = true;

  // Glowing strips: edges, spawn lines and circuit traces, all in one draw call.
  const strips = [];
  const strip = (x, z, w, d, color, y = 0.015, h = 0.02) => strips.push({ x, y, z, w, h, d, color });
  for (const s of [-1, 1]) {
    const team = s > 0 ? ORANGE : CYAN;
    strip(0, HALF * s, HALF * 2, 0.22, team, 0.05, 0.24);
    strip(0, 26.9 * s, 54, 0.06, team);
    for (const e of [-1, 1]) {
      strip(HALF * e, (HALF / 2) * s, 0.22, HALF, team, 0.05, 0.24);
      strip(26.9 * e, 13.5 * s, 0.06, 27, team);
      strip(3.5 * e, 11 * s, 0.07, 6, team);           // lane from the spawn line to the centre ring
      strip(7 * e, 14 * s, 7, 0.07, team);
      strip(10.5 * e, 17 * s, 0.07, 6, team);
    }
    strip(0, 8 * s, 7, 0.16, team);
  }
  const color = new THREE.Color(), obj = new THREE.Object3D();
  const stripMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), glow(0xffffff), strips.length);
  strips.forEach((b, i) => {
    obj.position.set(b.x, b.y, b.z);
    obj.scale.set(b.w, b.h, b.d);
    obj.updateMatrix();
    stripMesh.setMatrixAt(i, obj.matrix);
    stripMesh.setColorAt(i, color.set(b.color));
  });
  stripMesh.frustumCulled = false;
  scene.add(stripMesh);

  // Centre emblem: broken rings that turn slowly
  const rings = [[4.6, 4.75, 5, 0.9, 0.05], [5.1, 5.45, 3, 0.35, -0.08], [1.5, 1.6, 2, 0.8, 0.2]].map(([a, b, n, opacity, spin], k) => {
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const arc = (Math.PI * 2) / n;
      const m = new THREE.Mesh(flat(new THREE.RingGeometry(a, b, 24, 1, i * arc, arc * 0.86)), glow((i + k) % 2 ? ORANGE : CYAN, opacity));
      m.renderOrder = 1;
      g.add(m);
    }
    g.position.y = 0.02 + k * 0.004;
    scene.add(g);
    return { g, spin };
  });

  // Energy walls: bright at the floor, fading upwards
  const wallMap = canvasTexture(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#000'); g.addColorStop(0.75, '#2a2a2a'); g.addColorStop(1, '#bbb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#555';
    for (let x = 0; x < s; x += 32) ctx.fillRect(x + 3, 0, 29, s);
  });
  wallMap.repeat.set(14, 1);
  wallMap.wrapT = THREE.ClampToEdgeWrapping;
  const walls = [];
  for (let i = 0; i < 4; i++) {
    const m = add(new THREE.PlaneGeometry(HALF * 2, 3.2), glow([ORANGE, CYAN, CYAN, ORANGE][i], 0.4, {
      map: wallMap, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }), 1.6, 3);
    m.rotation.y = i < 2 ? 0 : Math.PI / 2;
    m.position[i < 2 ? 'z' : 'x'] = i % 2 ? -HALF : HALF;
    if (i > 1) m.material.color.set(0x5fb8d8);
    walls.push(m);
  }
  // Corner beacons
  const beam = new THREE.CylinderGeometry(0.16, 0.16, 60, 8, 1, true);
  for (const x of [-HALF, HALF]) for (const z of [-HALF, HALF]) {
    const m = add(beam, glow(z > 0 ? ORANGE : CYAN, 0.55, { blending: THREE.AdditiveBlending }), 30, 3);
    m.position.x = x; m.position.z = z;
  }

  // ---------------------------------------------------------------- upper layers
  const deckTile = gridTile(14, { fill: '#ffffff1c', line: '#ffffff' });
  const decks = [0x27ccff, 0xffbd39, 0xbd8aff].map((c, i) => {
    const deck = add(floor.geometry, new THREE.MeshBasicMaterial({
      color: c, map: deckTile, transparent: true, depthWrite: false, toneMapped: false,
    }), (i + 1) * STEP);
    return deck;
  });

  const pads = [CYAN, ORANGE].map((c) => {
    const pad = new THREE.Group();
    for (const [inner, outer, tint, opacity] of [[0, 0.72, c, 0.1], [0.73, 0.8, c, 0.95], [0.9, 0.93, c, 0.5]]) {
      const ring = new THREE.Mesh(flat(new THREE.RingGeometry(inner, outer, 48)), glow(tint, opacity, { side: THREE.DoubleSide }));
      ring.renderOrder = 2;
      pad.add(ring);
    }
    scene.add(pad);
    return pad;
  });

  // ---------------------------------------------------------------- light
  const key = new THREE.DirectionalLight(0xdff4ff, 2.2);
  key.castShadow = true;
  const res = lowSpec ? 1024 : 2048;
  key.shadow.mapSize.set(res, res);
  Object.assign(key.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 160 });
  key.shadow.normalBias = 0.02;
  key.shadow.bias = -0.0005;
  const cool = new THREE.DirectionalLight(CYAN, 1.6), warm = new THREE.DirectionalLight(ORANGE, 1.6);
  cool.position.set(-20, 8, -40);
  warm.position.set(20, 8, 40);
  scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x0b3a50, 1.1), key, key.target, cool, warm);
  const offset = new THREE.Vector3(30, 60, 20);

  // Mirrored copies of the fighters, seen through the glass floor (skipped on phones)
  const mirrors = [];
  const mirror = (f) => {
    const holder = new THREE.Group();
    holder.scale.y = -1;
    const copy = f.root.clone(true);
    copy.traverse((o) => { o.castShadow = false; });
    holder.add(copy);
    scene.add(holder);
    const from = [], to = [];
    f.root.traverse((o) => from.push(o));
    copy.traverse((o) => to.push(o));
    // only joints and the aura move; the body parts stay fixed to them
    const pairs = from.map((o, i) => [o, to[i]]).filter(([o]) => !o.isMesh || o === f.aura);
    return () => {
      for (const [a, b] of pairs) {
        b.position.copy(a.position);
        b.quaternion.copy(a.quaternion);
        b.scale.copy(a.scale);
        b.visible = a.visible;
      }
    };
  };

  let t = 0;
  return {
    groundHeight: () => 0,
    hitsObstacle: (p) => p.y < 0,
    update(dt, player, rival) {
      t += dt;
      key.position.copy(player.pos).add(offset);
      key.target.position.copy(player.pos);
      decks.forEach((deck) => {
        const gap = player.pos.y - deck.position.y;
        deck.visible = gap > -1;
        deck.material.opacity = THREE.MathUtils.clamp(1 + gap, 0, 1) * (gap > 4 ? 0.18 : 0.8);
      });
      [player, rival].forEach((f, i) => {
        pads[i].position.set(f.pos.x, f.level * STEP + 0.04, f.pos.z);
        pads[i].visible = !f.jump;
      });
      // slow, gentle movement only: no flashing
      ringMat.color.setScalar(0.92 + 0.08 * Math.sin(t * 0.8));
      floor.material.emissiveIntensity = 0.7 + 0.1 * Math.sin(t * 1.1);
      for (const w of walls) w.material.opacity = 0.36 + 0.06 * Math.sin(t * 1.4 + w.id);
      for (const r of rings) r.g.rotation.y = t * r.spin;
      if (!lowSpec) {
        if (!mirrors.length) mirrors.push(mirror(player), mirror(rival));
        for (const sync of mirrors) sync();
      }
    },
  };
}
