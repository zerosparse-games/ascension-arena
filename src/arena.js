import * as THREE from 'three';

export const LAYERS = ['BASEPLATE', 'LAYER 1', 'LAYER 2', 'LAYER 3'];
export const STEP = 6;
export const LIMIT = 27;

// Bake the studs and tile edges once. Mipmaps keep distant studs from shimmering.
function plateTexture(air) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = air ? '#ffffff36' : '#abb3be';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = air ? '#ffffffe0' : '#858e9b';
  ctx.lineWidth = air ? 5 : 2;
  ctx.strokeRect(0, 0, 512, 512);
  for (let x = 32; x < 512; x += 64) {
    for (let y = 32; y < 512; y += 64) {
      if (air) {
        ctx.fillStyle = '#ffffff90';
        ctx.fillRect(x - 2, y - 2, 4, 4);
      } else {
        for (const [offset, color] of [[4, '#77808c'], [-2, '#d2dae1'], [0, '#b5bec8']]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y + offset, 15, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 14);
  map.anisotropy = 4;
  return map;
}

export function buildArena(scene, { lowSpec = false } = {}) {
  scene.background = new THREE.Color(0x81caff);
  const blocks = [];
  const block = (x,y,z,w,h,d,color) => blocks.push({x,y,z,w,h,d,color});
  const yellow = 0xffb400, black = 0x293345, white = 0xf4f7ff;
  const red = 0xe73831, blue = 0x1460df;
  block(0,-0.52,0,56,1,56,black);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(56,56),
    new THREE.MeshStandardMaterial({map: plateTexture(false)}));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Paint the perimeter, spawn lines and centre square directly on the deck.
  for (const s of [-1,1]) {
    const team = s > 0 ? red : blue;
    block(0,0,27*s,54,.024,.25,team);
    block(27*s,0,0,.25,.024,54,white);
    block(0,0,8*s,7,.024,.25,team);
    block(0,0,3*s,6,.02,.12,white);
    block(3*s,0,0,.12,.02,6,white);
    for (let i=-26; i<=26; i+=2) {
      block(i,0,27.6*s,1,.03,.64,yellow);
      block(27.6*s,0,i,.64,.03,1,yellow);
    }
  }

  const markings = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), blocks.length);
  const obj = new THREE.Object3D();
  blocks.forEach(({x,y,z,w,h,d,color},i) => {
    obj.position.set(x,y,z);
    obj.scale.set(w,h,d);
    obj.updateMatrix();
    markings.setMatrixAt(i,obj.matrix);
    markings.setColorAt(i,new THREE.Color(color));
  });
  scene.add(markings);

  const grid = plateTexture(true);
  const decks = [0x27ccff,0xffbd39,0xbd8aff].map((color,i) => {
    const deck = new THREE.Mesh(floor.geometry, new THREE.MeshBasicMaterial({
      color, map:grid, transparent:true, depthWrite:false, toneMapped:false,
    }));
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = (i+1)*STEP;
    scene.add(deck);
    return deck;
  });
  const pads = [blue,red].map(color => {
    const pad = new THREE.Group();
    for (const [inner,outer,tint,opacity] of [[0,.72,black,.27],[.73,.81,color,.95],[.82,.86,white,.9]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner,outer,48),
        new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide}));
      ring.rotation.x = -Math.PI/2;
      ring.renderOrder = 2;
      pad.add(ring);
    }
    scene.add(pad);
    return pad;
  });
  const sun = new THREE.DirectionalLight(0xfff3de,2.1);
  sun.castShadow = true;
  const res = lowSpec ? 1024 : 2048;
  sun.shadow.mapSize.set(res,res);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:160});
  sun.shadow.normalBias = .02;
  sun.shadow.bias = -.0005;
  scene.add(new THREE.HemisphereLight(0xe0f2ff,0xa1a6b5,1.65),sun,sun.target);
  const offset = new THREE.Vector3(30,60,20);
  return {
    groundHeight: () => 0,
    hitsObstacle: p => p.y < 0,
    update(dt, player, rival) {
      sun.position.copy(player.pos).add(offset);
      sun.target.position.copy(player.pos);
      decks.forEach(deck => {
        const gap = player.pos.y - deck.position.y;
        deck.visible = gap > -1;
        deck.material.opacity = THREE.MathUtils.clamp(1+gap,0,1) * (gap > 4 ? .18 : .95);
      });
      [player,rival].forEach((f,i) => {
        pads[i].position.set(f.pos.x,f.level*STEP+.04,f.pos.z);
        pads[i].visible = !f.jump;
      });
    },
  };
}
