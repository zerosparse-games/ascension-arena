import * as THREE from 'three';

// Deterministic RNG so the arena is the same every match.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Terrain height: flat fighting floor in the middle, rolling hills outside. */
export function groundHeight(x, z) {
  const r = Math.hypot(x, z);
  const k = THREE.MathUtils.smoothstep(r, 90, 200);
  if (k <= 0) return 0;
  const h = Math.sin(x * 0.021) * Math.cos(z * 0.017) * 9 + Math.sin(x * 0.051 + z * 0.043) * 4 + 6;
  return Math.max(0, h) * k;
}

export function buildArena(scene, { lowSpec = false } = {}) {
  const rand = mulberry32(1337);

  // Sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1200, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x2c6fd8) },
        mid: { value: new THREE.Color(0x9fcbf2) },
        bottom: { value: new THREE.Color(0xe9dcbc) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(smoothstep(0.0, 0.6, h), 0.8)) : mix(mid, bottom, smoothstep(0.0, -0.2, h));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
  scene.fog = new THREE.Fog(0xb9d6ef, 140, 760);

  // Ground
  const size = 1600, seg = lowSpec ? 90 : 140;
  const groundGeo = new THREE.PlaneGeometry(size, size, seg, seg);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x7aa35a), dirt = new THREE.Color(0xc9b28a), dark = new THREE.Color(0x5d8446), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z));
    const r = Math.hypot(x, z);
    const n = Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.5 + 0.5;
    c.copy(grass).lerp(dark, n * 0.6);
    c.lerp(dirt, 1 - THREE.MathUtils.smoothstep(r, 28, 60));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // Arena markings: a faint ring on the fighting floor
  const ring = new THREE.Mesh(new THREE.RingGeometry(26, 26.6, 96), new THREE.MeshBasicMaterial({ color: 0xe8dcc0, transparent: true, opacity: 0.5 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  // Rock mesas (collidable, you can land on top)
  const obstacles = [];
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const rockA = new THREE.Color(0xa8714c), rockB = new THREE.Color(0xd4a77a);
  for (let i = 0; i < 26; i++) {
    let x, z, tries = 0;
    do {
      const a = rand() * Math.PI * 2, d = 34 + rand() * 170;
      x = Math.cos(a) * d; z = Math.sin(a) * d; tries++;
    } while (tries < 20 && obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 14));
    const r = 3 + rand() * 7, h = 10 + rand() * 34;
    const geo = new THREE.CylinderGeometry(r * 0.82, r * 1.12, h, 8, 5);
    const p = geo.attributes.position;
    const cols = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) {
      const vy = p.getY(v);
      const top = vy > h / 2 - 0.01;
      if (!top) { p.setX(v, p.getX(v) * (0.92 + rand() * 0.16)); p.setZ(v, p.getZ(v) * (0.92 + rand() * 0.16)); }
      const band = Math.sin((vy + h / 2) * 0.9) * 0.5 + 0.5;
      c.copy(rockA).lerp(rockB, band * 0.7);
      if (top) c.set(0x7d9a52);
      cols.set([c.r, c.g, c.b], v * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const base = groundHeight(x, z);
    const m = new THREE.Mesh(geo, rockMat);
    m.position.set(x, base + h / 2, z);
    m.castShadow = !lowSpec;
    m.receiveShadow = true;
    scene.add(m);
    obstacles.push({ x, z, r: r * 0.95, h: base + h });
  }

  // Scattered boulders (decoration)
  const boulderGeo = new THREE.DodecahedronGeometry(1, 0);
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0x9a7a5c, roughness: 1, flatShading: true });
  const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, 90);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < 90; i++) {
    const a = rand() * Math.PI * 2, d = 30 + rand() * 250;
    const sc = 0.4 + rand() * 2;
    v.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    v.y = groundHeight(v.x, v.z) + sc * 0.3;
    q.setFromEuler(e.set(rand() * 3, rand() * 3, rand() * 3));
    s.set(sc, sc * (0.6 + rand() * 0.5), sc);
    boulders.setMatrixAt(i, mtx.compose(v, q, s));
  }
  boulders.receiveShadow = true;
  scene.add(boulders);

  // Distant mountains
  const mountMat = new THREE.MeshStandardMaterial({ color: 0x8396ad, roughness: 1, flatShading: true });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rand() * 0.1, d = 560 + rand() * 160;
    const h = 90 + rand() * 180, r = 70 + rand() * 80;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6 + Math.floor(rand() * 3)), mountMat);
    m.position.set(Math.cos(a) * d, h / 2 - 10, Math.sin(a) * d);
    m.rotation.y = rand() * 3;
    scene.add(m);
  }

  // Clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xbfd6ee, emissiveIntensity: 0.35, flatShading: true });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const clouds = new THREE.Group();
  for (let i = 0; i < 22; i++) {
    const cl = new THREE.Group();
    const a = rand() * Math.PI * 2, d = 80 + rand() * 420;
    cl.position.set(Math.cos(a) * d, 110 + rand() * 120, Math.sin(a) * d);
    const puffs = 3 + Math.floor(rand() * 4);
    for (let j = 0; j < puffs; j++) {
      const p = new THREE.Mesh(cloudGeo, cloudMat);
      const sc = 8 + rand() * 12;
      p.scale.set(sc * 1.4, sc * 0.6, sc);
      p.position.set((j - puffs / 2) * 12 + rand() * 6, rand() * 4, rand() * 10);
      cl.add(p);
    }
    clouds.add(cl);
  }
  scene.add(clouds);

  // Lights
  const hemi = new THREE.HemisphereLight(0xd6ecff, 0x6b5a44, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lowSpec ? 1024 : 2048, lowSpec ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(30, 60, 20);

  return {
    obstacles,
    groundHeight,
    hitsObstacle(p) {
      for (const o of obstacles) {
        if (p.y < o.h && Math.hypot(p.x - o.x, p.z - o.z) < o.r) return true;
      }
      return p.y < groundHeight(p.x, p.z);
    },
    update(dt, focus) {
      sun.position.copy(focus).add(sunOffset);
      sun.target.position.copy(focus);
      clouds.rotation.y += dt * 0.004;
    },
  };
}
