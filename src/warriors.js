// The ring of giant neon warriors around the arena.
// Everything is drawn in code on a canvas (no image files), then wrapped round the arena.
//
// Figures use their own units: feet at y = 0, top of the head near y = 900, centred on x = 0.

const CYAN = '#28e6ff', ORANGE = '#ff8a2a';

function drawWarrior(ctx, kind, color) {
  // Closed shape: near-black body, soft outer glow, crisp neon edge.
  const shape = (pts, { width = 5, fill = '#040a14', alpha = 1 } = {}) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    stroke(width, alpha);
  };
  const stroke = (width, alpha = 1) => {
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    for (const [w, a, blur] of [[width * 2.6, 0.22, 26], [width, 0.95, 10]]) {
      ctx.globalAlpha = a * alpha; ctx.lineWidth = w; ctx.shadowBlur = blur;
      ctx.stroke();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  };
  const line = (pts, width = 3, alpha = 0.7) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    stroke(width, alpha);
  };
  const flip = (pts) => pts.map(([x, y]) => [-x, y]);
  const both = (pts, o) => { shape(pts, o); shape(flip(pts), o); };             // left and right parts
  const whole = (half, o) => shape([...half, ...flip(half).reverse()], o);      // one symmetrical part
  const lines = (pts, w, a) => { line(pts, w, a); line(flip(pts), w, a); };
  const glow = (pts) => {                                                       // eyes and visors
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.shadowColor = color; ctx.shadowBlur = 30; ctx.fillStyle = '#f2ffff'; ctx.fill(); ctx.fill();
    ctx.shadowBlur = 0;
  };
  const circle = (x, y, r, o = {}) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    if (o.fill !== null) { ctx.fillStyle = o.fill || '#040a14'; ctx.fill(); }
    stroke(o.width || 5, o.alpha || 1);
  };

  const cape = () => both([[40, 745], [165, 715], [215, 420], [265, 40], [190, 62], [130, 25], [70, 60], [20, 40]], { width: 3, fill: '#050c1a', alpha: 0.55 });
  const legs = () => {
    both([[14, 430], [100, 440], [112, 265], [92, 235], [100, 60], [138, 14], [138, 0], [42, 0], [50, 225], [34, 255], [14, 400]]);
    both([[44, 262], [106, 268], [100, 212], [74, 190], [48, 208]], { width: 4 });
    lines([[74, 185], [72, 45]]);
  };
  const torso = () => {
    whole([[0, 742], [62, 748], [152, 712], [146, 620], [104, 490], [0, 478]]);
    lines([[0, 612], [70, 628], [132, 668]]);
    lines([[0, 560], [60, 566], [108, 540]], 2.5, 0.5);
    line([[0, 725], [0, 490]], 2.5, 0.5);
  };
  const skirt = (n = 3) => {
    for (let i = n - 1; i >= 0; i--) {
      const a = (i * 112) / n, b = ((i + 1) * 112) / n;
      both([[a * 0.92, 500], [b * 0.92, 500], [b * 1.35, 345 + i * 12], [a * 1.3, 325 + i * 12]], { width: 3.5 });
    }
    whole([[0, 512], [106, 508], [108, 478], [0, 472]], { width: 4 });
  };
  const armSide = [[132, 712], [186, 692], [206, 560], [222, 430], [206, 398], [176, 402], [166, 440], [158, 560], [140, 640]];
  const armFront = [[132, 712], [190, 690], [206, 590], [176, 520], [46, 438], [14, 452], [18, 492], [120, 566], [138, 640]];
  const shoulders = (o = 0) => {
    both([[92, 752], [150, 778 + o], [216, 742 + o], [232, 652], [178, 664], [128, 690]]);
    lines([[126, 722], [178, 726], [222, 694]], 2.5, 0.6);
  };
  const neck = () => whole([[0, 790], [34, 790], [44, 735], [0, 728]], { width: 3 });
  // sword planted point-down between the feet, both hands on the grip
  const plantedSword = (guard = 74) => {
    whole([[0, 24], [17, 62], [19, 408], [0, 408]], { width: 4, fill: '#0b2030' });
    line([[0, 60], [0, 400]], 2.5, 0.8);
    whole([[0, 428], [guard, 434], [guard + 6, 412], [0, 402]], { width: 4 });
    whole([[0, 520], [11, 520], [11, 428], [0, 428]], { width: 4 });
    circle(0, 532, 15, { width: 4 });
    both([[2, 500], [34, 494], [38, 452], [4, 446]], { width: 3.5 });
  };
  const pole = (x, top) => shape([[x - 6, 0], [x + 6, 0], [x + 6, top], [x - 6, top]], { width: 3.5, fill: '#0b2030' });
  const fist = (x, y) => shape([[x - 24, y - 24], [x + 20, y - 28], [x + 26, y + 18], [x - 20, y + 24]], { width: 4 });

  if (kind === 'samurai') {
    cape(); legs(); torso(); skirt(4); both(armFront);
    both([[96, 756], [212, 752], [250, 600], [150, 618]]);                       // sode shoulder plates
    for (const k of [0.3, 0.55, 0.8]) lines([[96 + 54 * k, 756 - 138 * k], [212 + 38 * k, 752 - 152 * k]], 2.5, 0.65);
    neck();
    whole([[0, 872], [50, 866], [56, 806], [30, 768], [0, 758]]);                // mask
    both([[36, 868], [70, 862], [116, 776], [78, 770], [54, 812]]);              // neck guard
    whole([[0, 930], [44, 916], [70, 866], [0, 852]]);                           // helmet bowl
    both([[8, 890], [40, 906], [92, 1000], [100, 1042], [62, 984], [16, 926]], { fill: '#0b2030' }); // crest horns
    both([[12, 838], [44, 848], [42, 832], [16, 826]], { width: 2 });
    glow([[12, 836], [42, 846], [40, 834], [15, 828]]); glow([[-12, 836], [-42, 846], [-40, 834], [-15, 828]]);
    lines([[6, 792], [28, 784]], 3);
    plantedSword(30);
  } else if (kind === 'hoplite') {
    cape(); pole(244, 1010);
    shape([[244, 1110], [266, 1040], [250, 1004], [238, 1004], [222, 1040]], { fill: '#0b2030' });
    legs(); torso(); skirt(4); both(armSide); shoulders(); fist(236, 420); neck();
    whole([[0, 1000], [20, 994], [30, 940], [24, 890], [0, 880]], { fill: '#0b2030' });        // crest, seen from the front
    lines([[10, 990], [12, 895]], 2.5);
    whole([[0, 918], [46, 902], [62, 850], [58, 770], [26, 752], [14, 800], [0, 806]]);         // helmet
    glow([[10, 846], [48, 856], [46, 836], [16, 826]]); glow([[-10, 846], [-48, 856], [-46, 836], [-16, 826]]);
    circle(-168, 480, 148); circle(-168, 480, 122, { width: 3, fill: null, alpha: 0.7 });
    for (let i = 0; i < 6; i++) {                                                               // shield star
      const a = (i / 6) * Math.PI * 2;
      line([[-168, 480], [-168 + Math.cos(a) * 118, 480 + Math.sin(a) * 118]], 3, 0.6);
    }
    circle(-168, 480, 34);
  } else if (kind === 'knight') {
    cape(); legs(); torso(); skirt(2); both(armFront); shoulders(14); neck();
    whole([[0, 928], [44, 914], [62, 868], [58, 784], [28, 752], [0, 744]]);
    glow([[-50, 858], [50, 858], [48, 844], [-48, 844]]);
    line([[0, 926], [0, 750]], 4);
    for (const y of [820, 800, 780]) lines([[14, y], [38, y + 4]], 3, 0.7);
    both([[12, 924], [30, 990], [62, 1024], [58, 976], [40, 914]], { width: 4, fill: '#0b2030' });
    plantedSword(86);
  } else if (kind === 'viking') {
    cape(); legs(); torso(); skirt(3); both(armSide); shoulders(8); neck();
    whole([[0, 822], [46, 830], [52, 770], [30, 700], [0, 660]], { width: 4 });                  // beard
    lines([[14, 800], [12, 690]], 2.5, 0.6); lines([[32, 804], [28, 716]], 2.5, 0.6);
    whole([[0, 940], [42, 920], [60, 868], [56, 836], [0, 830]]);
    line([[0, 938], [0, 800]], 5);
    both([[50, 890], [92, 900], [124, 948], [122, 1010], [150, 940], [132, 874], [58, 852]], { fill: '#0b2030' });
    glow([[10, 852], [46, 858], [44, 842], [14, 838]]); glow([[-10, 852], [-46, 858], [-44, 842], [-14, 838]]);
    for (const s of [1, -1]) {                                                                   // a great axe in each hand
      const m = (pts) => pts.map(([x, y]) => [x * s, y]);
      shape(m([[212, 90], [224, 90], [246, 640], [234, 640]]), { width: 3.5, fill: '#0b2030' });
      shape(m([[238, 620], [300, 668], [336, 590], [316, 500], [234, 556]]), { fill: '#0b2030' });
      line(m([[318, 646], [318, 520]]), 2.5, 0.7);
      fist(214 * s, 414);
    }
  } else if (kind === 'valkyrie') {
    for (let i = 0; i < 6; i++) {                                                               // wings
      const t = i / 5;
      both([[60, 730 - i * 16], [190 + t * 70, 960 - t * 210], [330 - t * 30, 1040 - t * 330], [300 - t * 40, 900 - t * 320], [130, 650 - i * 26]], { width: 3.5, fill: '#050f1e' });
    }
    pole(0, 0);
    legs(); torso(); skirt(4); both(armFront); shoulders(-8); neck();
    both([[30, 880], [62, 850], [74, 730], [48, 700], [44, 800]], { width: 3.5 });                // hair
    whole([[0, 900], [42, 888], [54, 836], [38, 776], [0, 752]]);
    whole([[0, 960], [20, 900], [56, 860], [30, 858], [0, 838]], { fill: '#0b2030' });
    both([[50, 872], [92, 930], [86, 990], [128, 930], [104, 868], [56, 846]], { width: 4, fill: '#0b2030' });
    glow([[10, 834], [38, 842], [36, 828], [14, 822]]); glow([[-10, 834], [-38, 842], [-36, 828], [-14, 822]]);
    plantedSword(60);
  } else {                                                                                       // 'shadow': hooded, twin blades
    for (const s of [1, -1]) {                                                                   // crossed on the back
      const m = (pts) => pts.map(([x, y]) => [x * s, y]);
      shape(m([[60, 700], [196, 986], [212, 980], [82, 690]]), { width: 3.5, fill: '#0b2030' });
      line(m([[142, 892], [186, 872]]), 6, 1);
    }
    cape(); legs(); torso(); skirt(3); both(armSide); shoulders(-14); neck();
    whole([[0, 960], [40, 930], [78, 850], [84, 760], [50, 730], [0, 716]]);
    whole([[0, 900], [36, 880], [50, 826], [34, 776], [0, 756]], { width: 3, fill: '#01040a' });
    glow([[8, 834], [40, 850], [36, 832], [14, 824]]); glow([[-8, 834], [-40, 850], [-36, 832], [-14, 824]]);
    lines([[4, 800], [36, 806]], 3, 0.6);
    for (const s of [1, -1]) {
      const m = (pts) => pts.map(([x, y]) => [x * s, y]);
      shape(m([[202, 392], [222, 388], [300, 96], [284, 60], [262, 90]]), { width: 4, fill: '#0b2030' });
      fist(208 * s, 414);
    }
  }
}

const KINDS = ['samurai', 'hoplite', 'knight', 'viking', 'valkyrie', 'shadow'];

/** A third of the panorama (it repeats three times): six warriors in front of a city of light. */
export function warriorPanorama(w = 4096) {
  const h = w / 4;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.scale(w / 4096, h / 1024);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // skyline, far to near
  for (const [tone, edge, hMax, step, a] of [['#07142a', '#1c6f9c', 420, 66, 0.35], ['#050e1e', '#28b4e0', 290, 92, 0.5]]) {
    for (let x = 0; x < 4096; x += step) {
      const bw = Math.min(step * (0.55 + rand() * 0.4), 4090 - x), bh = hMax * (0.35 + rand() * 0.65);
      ctx.fillStyle = tone;
      ctx.fillRect(x, 1024 - bh, bw, bh);
      ctx.strokeStyle = edge; ctx.globalAlpha = a; ctx.lineWidth = 2;
      ctx.strokeRect(x, 1024 - bh, bw, bh + 5);
      ctx.fillStyle = rand() < 0.25 ? ORANGE : CYAN;
      for (let y = 1024 - bh + 16; y < 1000; y += 18) if (rand() < 0.4) ctx.fillRect(x + 6 + rand() * (bw - 26), y, 6 + rand() * 12, 3);
      ctx.globalAlpha = 1;
    }
  }
  const span = 4096 / KINDS.length;
  KINDS.forEach((kind, i) => {
    const cx = (i + 0.5) * span, color = i % 2 ? ORANGE : CYAN;
    // pillar of light behind each warrior, so the dark body stands out
    const g = ctx.createRadialGradient(cx, 520, 20, cx, 520, 340);
    g.addColorStop(0, color + '66'); g.addColorStop(0.6, color + '1e'); g.addColorStop(1, color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 340, 0, 680, 1024);
    ctx.save();
    ctx.translate(cx, 1000);
    ctx.scale(0.86, -0.86);
    drawWarrior(ctx, kind, color);
    ctx.restore();
  });
  // mist of light at their feet
  const mist = ctx.createLinearGradient(0, 780, 0, 1024);
  mist.addColorStop(0, '#0a5a8000'); mist.addColorStop(1, '#1590c0c0');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 780, 4096, 244);
  return canvas;
}
