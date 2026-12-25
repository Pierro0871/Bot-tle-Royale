// Rendu 3D de la cage (three.js). Lit l'état de Sim, ne le modifie jamais.
// Le plan (x, y) de la simulation devient (x, z) ici, et sa hauteur z devient y.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { SIZE, SAWS, HAMMERS } = root.Sim;
  const { rb, cyl, weld, piece, sawBlade, std, MATS } = root.Models;
  const MID = SIZE / 2, PI = Math.PI, HALF = PI / 2, TAU = PI * 2;
  const NIGHT = '#1a161c', RED = '#ee3524', BLUE = '#1f6df0';
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // Cadrages. L'objectif est toujours plus bas que ce qu'il vise : contre-plongée.
  const DUEL = { h: 34, look: 50, near: 205, spread: 0.5 };
  const FACE = { h: 13, look: 31, dist: 158, angle: 0.62 };

  function paint(w, h, f) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    f(cv.getContext('2d'), w, h);
    const t = new T.CanvasTexture(cv);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const stripes = (c, x, y, w, h, step) => {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.fillStyle = '#e0b020';
    c.fillRect(x, y, w, h);
    c.fillStyle = '#1b181d';
    for (let i = x - h; i < x + w; i += step * 2) { c.beginPath(); c.moveTo(i, y + h); c.lineTo(i + step, y + h); c.lineTo(i + step + h, y); c.lineTo(i + h, y); c.fill(); }
    c.restore();
  };

  // Ce que les métaux reflètent : une salle sombre et des panneaux lumineux.
  function reflections(gl) {
    const s = new T.Scene();
    s.add(new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: '#2a262c', side: T.BackSide })));
    const lamp = (c, k, w, h, x, y, z) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    for (const x of [-5, 0, 5]) lamp('#fff4e0', 9, 1.6, 7, x, 5.8, 0);
    lamp('#ff5a40', 4, 7, 2, -9, 1.5, 0);
    lamp('#4a8cff', 4, 7, 2, 9, 1.5, 0);
    lamp('#fff', 2.4, 12, 1.2, 0, 2.5, 9);
    lamp('#fff', 2.4, 12, 1.2, 0, 2.5, -9);
    const p = new T.PMREMGenerator(gl), map = p.fromScene(s, 0.03).texture;
    p.dispose();
    return map;
  }

  function floorCanvas(c, n) {
    const k = n / SIZE;
    c.save();
    c.scale(k, k);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const g = 62 + ((x * 7 + y * 13) % 5) * 4;
      c.fillStyle = `rgb(${g + 3},${g},${g + 1})`;
      c.fillRect(x * 150, y * 150, 150, 150);
    }
    for (let i = 0; i < 1500; i++) {
      c.strokeStyle = Math.random() < 0.6 ? `rgba(225,222,220,${Math.random() * 0.2})` : `rgba(20,16,20,${Math.random() * 0.25})`;
      c.lineWidth = 0.4 + Math.random();
      const x = Math.random() * SIZE, y = Math.random() * SIZE, a = Math.random() * TAU, l = 8 + Math.random() * 60;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.5) * l * 1.6, y + Math.sin(a + 0.5) * l * 1.6);
      c.stroke();
    }
    for (const [x, col] of [[110, RED], [670, BLUE]]) {
      c.globalAlpha = 0.85;
      c.fillStyle = col;
      c.fillRect(x, 390, 120, 120);
      c.globalAlpha = 1;
      c.lineWidth = 5;
      c.strokeStyle = '#eeeae2';
      c.strokeRect(x, 390, 120, 120);
    }
    c.fillStyle = 'rgba(238,234,226,.8)';
    c.font = '64px "Bowlby One", Impact, sans-serif';
    c.textAlign = 'center';
    c.fillText('BOT-TLE', MID, MID - 6);
    c.fillText('ROYALE', MID, MID + 58);
    for (const [x, y] of [[0, 0], [SIZE - 132, 0], [0, SIZE - 132], [SIZE - 132, SIZE - 132]]) stripes(c, x, y, 132, 132, 17);
    for (const x of [22, SIZE - 36]) stripes(c, x, 132, 14, SIZE - 264, 10);
    c.strokeStyle = 'rgba(18,14,18,.85)';
    c.lineWidth = 2.4;
    for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(i * 150, 0); c.lineTo(i * 150, SIZE); c.moveTo(0, i * 150); c.lineTo(SIZE, i * 150); c.stroke(); }
    c.fillStyle = '#2a262b';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) for (const [a, b] of [[9, 9], [141, 9], [9, 141], [141, 141]]) { c.beginPath(); c.arc(x * 150 + a, y * 150 + b, 2.6, 0, TAU); c.fill(); }
    c.restore();
  }

  function hall(scene) {
    const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const dark = std('#2b272e', { roughness: 0.9 }), frame = std('#4a464e', { metalness: 0.7, roughness: 0.4 });
    mesh(scene, new T.PlaneGeometry(6000, 6000).rotateX(-HALF), std('#1d191f', { roughness: 0.8 }), MID, -40, MID);
    mesh(scene, new T.BoxGeometry(SIZE + 60, 38, SIZE + 60), dark, MID, -20.5, MID);
    const glass = new T.MeshStandardMaterial({ color: '#cfe0e6', transparent: true, opacity: 0.075, roughness: 0.05, metalness: 0.2, depthWrite: false, side: T.DoubleSide });
    const kick = new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0.3, map: paint(1024, 32, (c, w, h) => stripes(c, 0, 0, w, h, 32)) });
    const ad = (text, bg, fg) => new T.MeshBasicMaterial({ map: paint(1024, 150, (c, w, h) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = fg;
      c.font = '96px "Bowlby One", Impact, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, w / 2, h / 2 + 7, w - 70);
    }) });
    const boards = [ad('BOT-TLE ROYALE', '#a32016', '#f4efe6'), ad('HUILE & FILS', '#cfcac2', '#1b181d'), ad('BOULONS DUPONT', '#b88d14', '#1b181d'), ad('GARAGE CENTRAL', '#1c4c9c', '#f4efe6')];
    const spots = [[], []], sides = [];
    for (let side = 0; side < 4; side++) {
      const g = new T.Group(), wall = new T.Group();
      g.position.set(MID, 0, MID);
      g.rotation.y = side * HALF;
      g.add(wall);
      scene.add(g);
      sides.push(wall);
      const parts = [];
      for (let i = 0; i <= 6; i++) parts.push(['f', rb(9, 250, 9, 1), [-MID + i * 150, 125, -MID - 6]]);
      for (const y of [34, 250]) parts.push(['f', rb(SIZE + 12, 8, 11, 1), [0, y, -MID - 6]]);
      for (const [, geo] of weld(parts)) mesh(wall, geo, frame).castShadow = true;
      mesh(wall, new T.PlaneGeometry(SIZE, 216), glass, 0, 142, -MID - 6);
      mesh(wall, new T.BoxGeometry(SIZE, 31, 5), kick, 0, 15, -MID - 5);
      for (let i = 0; i < 3; i++) mesh(g, new T.PlaneGeometry(560, 82), boards[(i + side) % 4], (i - 1) * 600, 14, -MID - 398);
      for (let row = 0; row < 9; row++) {
        const y = 40 + row * 44, z = -MID - 430 - row * 62;
        mesh(g, new T.BoxGeometry(SIZE + 1000 + row * 124, y, 62), dark, 0, y / 2 - 20, z);
        for (let x = -MID - 440 - row * 52; x < MID + 440 + row * 52; x += 42) {
          if (Math.random() < 0.14) continue;
          const v = new T.Vector3(x + Math.random() * 12, y - 20, z).applyAxisAngle(new T.Vector3(0, 1, 0), side * HALF);
          spots[Math.random() < 0.5 ? 0 : 1].push([v.x + MID, v.y, v.z + MID, 0.92 + Math.random() * 0.2, side * HALF]);
        }
      }
    }
    // Le public.
    const person = weld([['a', new T.CapsuleGeometry(9.5, 24, 3, 8), [0, 22, 0], [0, 0, 0], [1.15, 1, 0.8]], ['a', new T.SphereGeometry(7.6, 10, 8), [0, 51, 0]], ['a', new T.CapsuleGeometry(3, 20, 2, 6), [-13, 47, 4], [0, 0, 0.3]], ['a', new T.CapsuleGeometry(3, 20, 2, 6), [13, 47, 4], [0, 0, -0.3]]])[0][1];
    const hues = ['#7c3a34', '#8c7440', '#8f8a84', '#3d5480', '#74506a', '#4b4650', '#4b4650', '#5c4a42'].map((h) => new T.Color(h));
    const crowd = spots.map((list) => {
      const m = new T.InstancedMesh(person, new T.MeshStandardMaterial({ roughness: 0.9 }), list.length);
      const at = new T.Object3D();
      list.forEach(([x, y, z, s, a], i) => {
        at.position.set(x, y, z);
        at.rotation.y = a;
        at.scale.setScalar(s);
        at.updateMatrix();
        m.setMatrixAt(i, at.matrix);
        m.setColorAt(i, hues[Math.floor(Math.random() * hues.length)]);
      });
      m.frustumCulled = false;
      scene.add(m);
      return m;
    });
    // Charpente et projecteurs.
    const truss = [];
    for (const s of [-1, 1]) for (const o of [-14, 14]) {
      truss.push(['f', cyl(4, 1500), [MID, 560 + o, MID + s * 330], [0, 0, HALF]], ['f', cyl(4, 1500), [MID + s * 330, 560 + o, MID], [HALF, 0, 0]]);
    }
    for (const s of [-1, 1]) for (let i = -14; i < 14; i++) truss.push(['f', cyl(2, 48), [MID + i * 52, 560, MID + s * 330], [0, 0, i % 2 ? 0.9 : -0.9]]);
    for (const [, geo] of weld(truss)) mesh(scene, geo, frame);
    const beam = paint(4, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    for (const [sx, sz, col] of [[-1, -1, '#ff9a80'], [1, -1, '#8fb8ff'], [-1, 1, '#ff9a80'], [1, 1, '#8fb8ff'], [0, -1, '#fff0d8'], [0, 1, '#fff0d8']]) {
      const from = new T.Vector3(MID + sx * 330, 530, MID + sz * 330), to = new T.Vector3(MID + sx * 90, 0, MID + sz * 40);
      const g = new T.Group();
      g.position.copy(from);
      g.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), to.sub(from).normalize());
      scene.add(g);
      mesh(g, cyl(24, 40, 15), frame, 0, 12, 0);
      mesh(g, new T.CircleGeometry(21, 20).rotateX(HALF), new T.MeshBasicMaterial({ color: col, fog: false }), 0, -9, 0);
      mesh(g, new T.CylinderGeometry(20, 120, 540, 28, 1, true).translate(0, -280, 0), new T.MeshBasicMaterial({ color: col, map: beam, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    }
    return { crowd, sides };
  }

  function create(canvas) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFSoftShadowMap;
    gl.toneMapping = T.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.25;
    const scene = new T.Scene();
    scene.background = new T.Color(NIGHT);
    scene.fog = new T.Fog(NIGHT, 900, 2500);
    scene.environment = reflections(gl);
    const eye = new T.PerspectiveCamera(46, 1, 4, 6000);
    scene.add(new T.HemisphereLight('#e8e4ee', '#5b4c48', 0.9));
    const key = new T.DirectionalLight('#fff1dc', 3.2);
    key.position.set(MID + 160, 800, MID + 260);
    key.target.position.set(MID, 0, MID);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -640, right: 640, top: 640, bottom: -640, near: 200, far: 1500 });
    key.shadow.normalBias = 0.8;
    scene.add(key, key.target);
    for (const [s, col] of [[-1, '#ff5238'], [1, '#3f7dff']]) {
      const l = new T.DirectionalLight(col, 1.5);
      l.position.set(MID + s * 600, 160, MID - 120);
      l.target = key.target;
      scene.add(l);
    }
    const flash = new T.PointLight('#ffb050', 0, 420, 1.4);
    scene.add(flash);
    const { crowd, sides } = hall(scene);

    // Sol : une seule texture, sur laquelle les chocs laissent des marques.
    const N = 2048;
    const floorMap = paint(N, N, floorCanvas), ink = floorMap.image.getContext('2d');
    const clean = document.createElement('canvas');
    clean.width = clean.height = N;
    clean.getContext('2d').drawImage(floorMap.image, 0, 0);
    // La police du logo peut arriver après le premier dessin.
    if (document.fonts) document.fonts.load('64px "Bowlby One"').then(() => { floorCanvas(clean.getContext('2d'), N); wipe(); }).catch(() => {});
    const wipe = () => { ink.drawImage(clean, 0, 0); floorMap.needsUpdate = true; };
    const floor = new T.Mesh(new T.PlaneGeometry(SIZE, SIZE).rotateX(-HALF), new T.MeshStandardMaterial({ map: floorMap, roughness: 0.5, metalness: 0.45 }));
    floor.position.set(MID, 0, MID);
    floor.receiveShadow = true;
    scene.add(floor);
    let markT = 0;
    function mark(x, y, size) {
      const k = N / SIZE;
      ink.save();
      ink.translate(x * k, y * k);
      const g = ink.createRadialGradient(0, 0, 0, 0, 0, size * k);
      g.addColorStop(0, 'rgba(14,10,12,.4)');
      g.addColorStop(1, 'rgba(14,10,12,0)');
      ink.fillStyle = g;
      ink.fillRect(-size * k, -size * k, size * 2 * k, size * 2 * k);
      ink.strokeStyle = 'rgba(235,230,225,.45)';
      for (let i = 0; i < 5; i++) { ink.rotate(Math.random() * TAU); ink.lineWidth = 1 + Math.random() * 2; ink.beginPath(); ink.moveTo(size * 0.2 * k, 0); ink.lineTo(size * k * (0.5 + Math.random()), 6); ink.stroke(); }
      ink.restore();
      markT = Math.max(markT, 0.01);
    }

    // Pièges.
    const slotMat = std('#0d0b0e', { roughness: 1 });
    const saws = [0, 1, 2, 3].map(() => {
      const g = new T.Group(), blade = piece('floor-saw', () => [['blade', sawBlade(34, 20, 4), [0, 0, 0]], ['steel', cyl(9, 9), [0, 0, 0], [HALF, 0, 0]]]);
      const slot = new T.Mesh(new T.BoxGeometry(76, 0.8, 12), slotMat);
      const lampMat = new T.MeshBasicMaterial({ color: '#4a1410' });
      for (const s of [-1, 1]) { const l = new T.Mesh(new T.BoxGeometry(76, 1.6, 3), lampMat); l.position.z = s * 9; g.add(l); }
      g.add(slot, blade);
      scene.add(g);
      return { g, blade, lampMat };
    });
    const hammers = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
      const g = new T.Group(), arm = piece('pulverizer', () => [
        ['steel', rb(104, 9, 12, 1.5), [46, 0, 0]],
        ['yellow', rb(40, 46, 44, 4), [98, -6, 0]], ['dark', rb(42, 8, 46, 2), [98, 12, 0]],
        ['blade', rb(36, 6, 40, 1), [98, -31, 0]],
      ]);
      g.add(piece('pulverizer-post', () => [['dark', rb(26, 44, 30, 2), [0, 22, 0]], ['steel', cyl(7, 38), [0, 36, 0], [HALF, 0, 0]]]), arm);
      arm.position.y = 36;
      g.position.set(MID + sx * (MID - 6), 0, MID + sz * (MID - 6));
      g.rotation.y = Math.atan2(sz, -sx);
      scene.add(g);
      return arm;
    });
    class Helix extends T.Curve {
      getPoint(t, p = new T.Vector3()) { const a = t * TAU * 22; return p.set(Math.cos(a) * 11, Math.sin(a) * 11, (t - 0.5) * (SIZE - 270)); }
    }
    const thread = new T.TubeGeometry(new Helix(), 420, 3, 5);
    const screws = [14, SIZE - 14].map((x) => {
      const g = new T.Group();
      g.add(new T.Mesh(thread, MATS.steel), new T.Mesh(cyl(9, SIZE - 270).rotateX(HALF), MATS.rust));
      g.position.set(x, 12, MID);
      scene.add(g);
      return g;
    });

    let w = null, W = 1, H = 1, ratio = 1, slow = 0, clock = 0, cheer = 0;
    const bots = new Map();
    let parts = [];
    const cam = { th: HALF, x: MID, y: MID, dist: 400, h: 40, look: 45, shake: 0 };
    const tmp = new T.Object3D(), color = new T.Color(), vec = new T.Vector3(), dir = new T.Vector3(), X = new T.Vector3(1, 0, 0);

    function swarm(geo, mat, max) {
      const m = new T.InstancedMesh(geo, mat, max);
      m.setColorAt(0, color.set('#fff'));
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    }
    const puff = paint(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,.8)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    const kinds = {
      spark: swarm(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ toneMapped: false, blending: T.AdditiveBlending, transparent: true, depthWrite: false }), 900),
      chip: swarm(new T.BoxGeometry(1, 0.35, 0.7), new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0.6 }), 160),
      smoke: swarm(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: puff, transparent: true, opacity: 0.32, depthWrite: false }), 220),
      fire: swarm(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), 260),
    };

    // Accessoires des outils : bulles, câbles, mines.
    const bubble = new T.MeshBasicMaterial({ color: '#58c8ff', transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false });
    // Anneau de couleur sous chaque robot : on se repère d'un coup d'œil.
    const rings = [RED, BLUE].map((c) => { const m = new T.Mesh(new T.RingGeometry(52, 57, 48).rotateX(-HALF), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false })); m.renderOrder = 1; scene.add(m); return m; });
    const domes = [0, 1].map(() => { const m = new T.Mesh(new T.IcosahedronGeometry(58, 3), bubble); m.visible = false; scene.add(m); return m; });
    const cables = [0, 1].map(() => { const m = new T.Mesh(cyl(1.5, 1).rotateZ(HALF), MATS.steel); m.visible = false; scene.add(m); return m; });
    const mines = Array.from({ length: 6 }, () => {
      const g = piece('mine', Models.mineParts), lamp = new T.Mesh(new T.SphereGeometry(3, 10, 8), new T.MeshBasicMaterial({ color: '#ff3a20' }));
      lamp.position.y = 7;
      g.add(lamp);
      scene.add(g);
      return { g, lamp };
    });
    function drawTools() {
      w.bots.forEach((b, i) => {
        const at = bots.get(b).at, foe = bots.get(w.bots[1 - i]).at;
        domes[i].visible = b.shield > 0;
        domes[i].position.set(at.x, 20 + b.z, at.y);
        domes[i].rotation.y = clock * 2;
        cables[i].visible = b.hook > 0;
        if (b.hook <= 0) return;
        // Le câble part, puis se ramène.
        const k = Math.min(1, (0.4 - b.hook) / 0.1), d = Math.hypot(foe.x - at.x, foe.y - at.y);
        const a = b.hooked ? Math.atan2(foe.y - at.y, foe.x - at.x) : b.a, len = (b.hooked ? d : 330) * k;
        cables[i].position.set(at.x + Math.cos(a) * len / 2, 30, at.y + Math.sin(a) * len / 2);
        cables[i].rotation.y = -a;
        cables[i].scale.x = Math.max(1, len);
      });
      mines.forEach(({ g, lamp }, i) => {
        const m = w.mines[i];
        g.visible = !!m;
        if (!m) return;
        g.position.set(m.x, 0, m.y);
        lamp.material.color.set(m.t > 0.6 && Math.sin(clock * 14 + i) > 0 ? '#ff3a20' : '#45100a');
      });
    }

    function resize() {
      const b = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(b.width));
      H = Math.max(1, Math.round(b.height));
      ratio = Math.min(root.devicePixelRatio || 1, 2);
      gl.setPixelRatio(ratio);
      gl.setSize(W, H, false);
    }

    // Une machine lente perd en netteté, puis ses ombres, plutôt qu'en fluidité.
    function adapt(dt) {
      slow = slow * 0.97 + dt * 0.03;
      if (slow < 0.03) return;
      slow = 0;
      if (ratio > 0.75) {
        ratio = Math.max(0.75, ratio * 0.75);
        gl.setPixelRatio(ratio);
      } else key.castShadow = false;
    }

    function undress() {
      for (const m of bots.values()) { scene.remove(m.all); m.dispose(); }
      bots.clear();
    }

    function reset(world) {
      w = world;
      parts = [];
      undress();
      wipe();
    }

    // Jet de particules ; a : direction privilégiée, spread : ouverture.
    function burst(kind, x, y, h, n, o) {
      for (let i = 0; i < n; i++) {
        const a = o.a === undefined ? Math.random() * TAU : o.a + (Math.random() - 0.5) * (o.spread || 1);
        const v = o.v * (0.25 + Math.random() * 0.75);
        parts.push({ kind, x, y: h, z: y, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up || 0) * (0.2 + Math.random() * 0.8), t: 0, life: o.life * (0.5 + Math.random() * 0.5), size: o.size * (0.5 + Math.random() * 0.7), color: Array.isArray(o.color) ? o.color[i % o.color.length] : o.color, spin: Math.random() * 9 });
      }
      if (parts.length > 1300) parts.splice(0, parts.length - 1300);
    }
    const sparks = (x, y, h, n, v, a, spread) => {
      burst('spark', x, y, h, n, { a, spread, v, up: v * 0.75, life: 0.7, size: 1.6, color: ['#fff3c8', '#ffc050', '#ff8a28'] });
      flash.position.set(x, h + 14, y);
      flash.intensity = Math.max(flash.intensity, Math.min(9000, n * 170));
    };
    function shake(k) { if (!calm.matches) cam.shake = Math.min(11, cam.shake + k); }

    function event(e) {
      const { x, y } = e;
      if (e.type === 'hit') {
        const big = e.amount, b = e.bot;
        if (e.cause === 'flamme') { if (Math.random() < 0.5) burst('smoke', b.x, b.y, 28, 1, { v: 30, up: 90, life: 1, size: 34, color: '#5a5456' }); return; }
        if (e.cause === 'chute') return;
        const from = e.src || { x, y }, a = Math.atan2(b.y - from.y, b.x - from.x) + (e.cause === 'scie' ? PI : 0);
        const ground = e.cause === 'sol' || e.cause === 'vis';
        const n = Math.round(Math.min(90, 7 + big * 6));
        sparks(x, y, ground ? 12 : e.z, n, 170 + Math.min(330, big * 26), ground ? undefined : a, e.cause === 'scie' ? 1.1 : 2.4);
        if (big > 3) {
          burst('chip', x, y, 24, Math.round(Math.min(9, big * 0.7)), { v: 210, up: 330, life: 7, size: 9, color: [b.side ? BLUE : RED, '#8d8b92', '#2b282f'] });
          burst('smoke', x, y, 22, 4, { v: 50, up: 60, life: 0.9, size: 46, color: '#8d8784' });
          mark(b.x, b.y, 16 + big);
          shake(Math.min(8, big * 0.6));
          cheer = Math.min(1, cheer + big / 14);
        }
      } else if (e.type === 'land') {
        burst('smoke', x, y, 6, 8, { v: 110, up: 20, life: 0.7, size: 38, color: '#9a938e' });
        sparks(x, y, 4, 12, 190);
        mark(x, y, 26);
        shake(e.v / 110);
      } else if (e.type === 'wall') { sparks(x, y, 20, 18, 240); shake(3); } else if (e.type === 'bump') sparks(x, y, 18, 10, 190);
      else if (e.type === 'scoop') { sparks(x, y, 5, e.front === 'pointes' ? 26 : 34, 260, e.bot.a, 1.4); shake(4); cheer = Math.min(1, cheer + 0.5); } else if (e.type === 'blast') {
        burst('fire', x, y, 10, 14, { v: 90, up: 200, life: 0.45, size: 60, color: ['#ff8a28', '#ffd070'] });
        burst('smoke', x, y, 10, 10, { v: 90, up: 130, life: 1.3, size: 60, color: '#5a5456' });
        sparks(x, y, 8, 60, 360);
        mark(x, y, 46);
        shake(8);
        cheer = 1;
      } else if (e.type === 'jump') burst('smoke', x, y, 5, 12, { v: 130, up: 20, life: 0.6, size: 36, color: '#b8b0aa' });
      else if (e.type === 'repair') burst('fire', x, y, 26, 16, { v: 60, up: 110, life: 0.8, size: 16, color: '#58ff9a' });
      else if (e.type === 'brick') {
        burst('fire', x, y, 18, 6, { v: 60, up: 60, life: 0.3, size: 46, color: '#ffd070' });
        burst('chip', x, y, 18, 8, { v: 260, up: 260, life: 5, size: 8, color: ['#f2c230', '#26242b'] });
      } else if (e.type === 'boost') burst('smoke', x, y, 7, 7, { v: 80, up: 20, life: 0.5, size: 30, color: '#8d8784' });
      else if (e.type === 'strike' && !e.hit && e.weapon === 'marteau') { sparks(x, y, 5, 16, 200); mark(x, y, 14); shake(2); } else if (e.type === 'strike' && e.weapon === 'verin') burst('smoke', x, y, 10, 9, { v: 90, up: 90, life: 0.55, size: 34, color: '#e8e4e0' });
      else if (e.type === 'slam') { sparks(x, y, 6, 46, 330); burst('smoke', x, y, 6, 12, { v: 160, up: 30, life: 0.8, size: 46, color: '#9a938e' }); mark(x, y, 34); shake(8); } else if (e.type === 'over' && e.by === 'ko') {
        const b = e.loser;
        burst('fire', b.x, b.y, 26, 26, { v: 130, up: 210, life: 0.6, size: 80, color: ['#ff8a28', '#ffd070', '#ff4a18'] });
        burst('smoke', b.x, b.y, 26, 20, { v: 110, up: 170, life: 2.2, size: 90, color: ['#5a5456', '#3d383c'] });
        burst('chip', b.x, b.y, 26, 26, { v: 300, up: 520, life: 9, size: 13, color: [b.side ? BLUE : RED, '#8d8b92', '#2b282f'] });
        sparks(b.x, b.y, 26, 120, 520);
        mark(b.x, b.y, 80);
        shake(11);
        cheer = 1;
      }
    }

    function drawParts(dt) {
      parts = parts.filter((p) => (p.t += dt) < p.life);
      const n = { spark: 0, chip: 0, smoke: 0, fire: 0 };
      for (const p of parts) {
        const k = p.t / p.life, mesh = kinds[p.kind];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const solid = p.kind === 'spark' || p.kind === 'chip';
        if (solid) {
          p.vy -= 900 * dt;
          if (p.y < 1.5) { p.y = 1.5; p.vy *= -0.38; p.vx *= 0.62; p.vz *= 0.62; }
          for (const [q, v] of [['x', 'vx'], ['z', 'vz']]) if (p[q] < 4 || p[q] > SIZE - 4) { p[q] = Math.max(4, Math.min(SIZE - 4, p[q])); p[v] *= -0.4; }
        } else { p.vx *= 1 - 2.6 * dt; p.vz *= 1 - 2.6 * dt; p.vy *= 1 - 1.4 * dt; }
        if (n[p.kind] >= mesh.instanceMatrix.count) continue;
        tmp.position.set(p.x, p.y, p.z);
        if (p.kind === 'spark') {
          dir.set(p.vx, p.vy, p.vz);
          const v = dir.length();
          tmp.quaternion.setFromUnitVectors(X, dir.divideScalar(v || 1));
          const s = p.size * (1 - k * 0.7);
          tmp.scale.set(3 + v * 0.045, s, s);
          color.set(p.color).multiplyScalar(1.5 * (1 - k * k));
        } else if (p.kind === 'chip') {
          const s = p.size * Math.min(1, (1 - k) * 6), still = Math.abs(p.vy) + Math.abs(p.vx) < 12;
          if (!still) p.turn = (p.turn || 0) + dt * 9;
          tmp.rotation.set(still ? 0 : p.turn + p.spin, p.spin, still ? 0 : p.turn);
          tmp.scale.setScalar(s);
          color.set(p.color);
        } else {
          const near = Math.max(0, Math.min(1, (tmp.position.distanceTo(eye.position) - 60) / 120));
          tmp.quaternion.copy(eye.quaternion);
          tmp.scale.setScalar(p.size * (p.grow ? 0.25 + k * 1.5 : 0.5 + k) * Math.min(1, (1 - k) * 2.2) * near);
          color.set(p.color);
        }
        tmp.updateMatrix();
        mesh.setMatrixAt(n[p.kind], tmp.matrix);
        mesh.setColorAt(n[p.kind]++, color);
      }
      for (const k in kinds) {
        kinds[k].count = n[k];
        kinds[k].instanceMatrix.needsUpdate = kinds[k].instanceColor.needsUpdate = true;
      }
    }

    function drawBot(b, alpha, dt) {
      let m = bots.get(b);
      if (!m) {
        m = Models.robot(b.build, b.side ? BLUE : RED);
        scene.add(m.all);
        bots.set(b, m);
      }
      m.at = { x: b.px + (b.x - b.px) * alpha, y: b.py + (b.y - b.py) * alpha };
      m.all.position.set(m.at.x, b.pz + (b.z - b.pz) * alpha, m.at.y);
      m.all.rotation.y = -(b.pa + wrap(b.a - b.pa) * alpha);
      m.animate(b, dt);
      if (b.firing && dt > 0) {
        const c = Math.cos(b.a), s = Math.sin(b.a), x = m.at.x + c * 52, y = m.at.y + s * 52, h = 23 + (b.build.move === 'pattes' ? 9 : 0);
        for (let i = Math.random() < (dt * 110) % 1 ? 0 : 1; i <= dt * 110; i++) {
          const a = b.a + (Math.random() - 0.5) * 0.5, v = 330 + Math.random() * 190;
          parts.push({ kind: 'fire', grow: true, x, y: h, z: y, vx: Math.cos(a) * v + b.vx, vz: Math.sin(a) * v + b.vy, vy: Math.random() * 26, t: 0, life: 0.34 + Math.random() * 0.2, size: 40, color: ['#ff7a1c', '#ffb040', '#ff4a10'][i % 3], spin: 0 });
        }
        flash.position.set(m.at.x + c * 110, 40, m.at.y + s * 110);
        flash.intensity = Math.max(flash.intensity, 3600);
      }
      if (b.burn > 0 && Math.random() < dt * 34) burst('fire', m.at.x, m.at.y, 26 + b.z, 1, { v: 26, up: 80, life: 0.4, size: 30, color: ['#ff8a28', '#ffd070'][Math.floor(Math.random() * 2)] });
      // L'état de la machine se lit sur elle : fumée, puis flammes.
      const life = b.hp / b.maxHp;
      if (life < 0.5 && Math.random() < dt * (life <= 0 ? 26 : 16 * (0.6 - life))) burst('smoke', m.at.x, m.at.y, 30 + b.z, 1, { v: 16, up: 90, life: 1.7, size: 52, color: life < 0.2 ? '#4a4447' : '#8d8784' });
      if (life < 0.2 && Math.random() < dt * 22) burst('fire', m.at.x, m.at.y, 24 + b.z, 1, { v: 14, up: 90, life: 0.45, size: 30, color: '#ff8a28' });
      return m;
    }

    function drawHazards(dt) {
      w.saws.forEach((s, i) => {
        const o = saws[i];
        o.g.position.set(s.x, 0.4, s.y);
        o.blade.position.y = -38 + s.h * 36;
        o.blade.visible = s.h > 0;
        o.blade.rotation.z -= dt * 30;
        o.lampMat.color.set(s.h > 0 || (s.warn && Math.sin(clock * 26) > 0) ? '#ff3a20' : '#4a1410');
      });
      w.hammers.forEach((h, i) => {
        const k = h.t / HAMMERS.windup, c = HAMMERS.cool - h.cool;
        hammers[i].rotation.z = h.t > 0 ? (k < 0.78 ? 1.15 + k * 0.3 : 1.38 * (1 - ((k - 0.78) / 0.22) ** 2)) : h.cool > 0 ? 1.15 * Math.max(0, Math.min(1, (c - 0.4) / 1.4)) : 1.15;
      });
      screws.forEach((g, i) => { g.rotation.z += dt * (i ? -5 : 5); });
    }

    // face : robot filmé de près (menu, résultat), sinon la caméra cadre le duel.
    // blue : arène vue du côté du robot bleu, pour que chaque joueur parte à gauche ; versus : vue de profil ; area : partie visible de l'écran.
    const view = (versus, blue) => (versus ? HALF : blue ? 0.32 - HALF : HALF + 0.32);
    function draw({ face, versus, blue, alpha, dt, real, area, cut }) {
      clock += dt;
      adapt(real);
      const [a, b] = w.bots.map((r) => drawBot(r, alpha, dt).at);
      drawHazards(dt);
      rings.forEach((r, i) => { const b = w.bots[i], { at } = bots.get(b); r.visible = !face; r.position.set(at.x, 0.7, at.y); r.scale.setScalar(b.r / 36); });
      drawTools();
      drawParts(dt);
      flash.intensity *= Math.exp(-13 * real);
      cheer *= Math.exp(-0.9 * real);
      crowd.forEach((m, i) => { m.position.y = calm.matches ? 0 : Math.abs(Math.sin(clock * 5 + i * 1.6)) * (2 + cheer * 15); });
      if (markT > 0 && (markT += real) > 0.25) { markT = 0; floorMap.needsUpdate = true; }

      const aspect = area ? area.w / area.h : W / H;
      const goal = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const sep = Math.hypot(b.x - a.x, b.y - a.y);
      if (face) {
        const m = bots.get(face).at;
        Object.assign(goal, m, { th: face.a + FACE.angle, dist: Math.min(300, FACE.dist * Math.max(1, 1.25 / aspect) * (area ? H / area.h : 1)), h: FACE.h, look: FACE.look });
      } else {
        // Angle de 3/4 presque fixe, pour que « haut » reste toujours vers le fond. La caméra ne se
        // décale un peu que si un robot cache l'autre.
        const base = view(versus, blue), line = Math.atan2(b.y - a.y, b.x - a.x);
        const off = Math.atan(Math.tan(line - cam.th)), hidden = Math.max(0, 1 - Math.abs(off) / 0.6);
        const near = base + (off < 0 ? 1 : -1) * 0.4 * hidden;
        // Recul nécessaire pour que chaque robot tienne dans la largeur, même celui du premier plan.
        const half = Math.tan(eye.fov * PI / 360) * aspect * 0.94, c = Math.cos(cam.th), s = Math.sin(cam.th);
        const need = [a, b].map((r) => { const x = r.x - goal.x, y = r.y - goal.y; return x * c + y * s + (Math.abs(y * c - x * s) + 62) / half; });
        const dist = Math.max((DUEL.near + sep * DUEL.spread) * Math.max(1, 1.45 / aspect), ...need);
        Object.assign(goal, { th: near, dist, h: DUEL.h + dist * 0.025, look: DUEL.look });
      }
      const k = cut ? 1 : 1 - Math.exp(-(face ? 2.4 : 4) * real);
      for (const f of ['x', 'y', 'dist', 'h', 'look']) cam[f] += (goal[f] - cam[f]) * k;
      cam.th += wrap(goal.th - cam.th) * (cut ? 1 : 1 - Math.exp(-(face ? 2.4 : 1.6) * real));
      cam.shake *= Math.exp(-8 * real);
      const j = () => (Math.random() - 0.5) * cam.shake, lim = 345;
      const ex = Math.max(-lim, Math.min(SIZE + lim, cam.x + Math.cos(cam.th) * cam.dist)), ez = Math.max(-lim, Math.min(SIZE + lim, cam.y + Math.sin(cam.th) * cam.dist));
      eye.position.set(ex + j(), cam.h + j(), ez + j());
      eye.lookAt(cam.x, cam.look, cam.y);
      eye.aspect = W / H;
      if (area) eye.setViewOffset(W, H, W / 2 - (area.x + area.w / 2), H / 2 - (area.y + area.h / 2), W, H);
      else eye.clearViewOffset();
      eye.updateProjectionMatrix();
      // La paroi devant l'objectif s'efface.
      [ez < 60, ex < 60, ez > SIZE - 60, ex > SIZE - 60].forEach((hide, i) => { sides[i].visible = !hide; });
      saws.forEach(({ g }) => { g.visible = Math.hypot(g.position.x - ex, g.position.z - ez) > 150; });
      hammers.forEach((h) => { h.parent.visible = Math.hypot(h.parent.position.x - ex, h.parent.position.z - ez) > 190; });
      gl.render(scene, eye);
    }

    // Vignettes du menu, avec le même éclairage que l'arène.
    function portrait(cv, build, side) {
      const studio = new T.Scene(), m = Models.robot(build, side ? BLUE : RED);
      studio.background = new T.Color('#4a444c');
      studio.environment = scene.environment;
      const lamp = new T.DirectionalLight('#fff1dc', 3.6);
      lamp.position.set(90, 140, 90);
      m.animate(root.Sim.create({ builds: [build, build] }).bots[0], 0);
      studio.add(new T.HemisphereLight('#e8e4ee', '#5b4c48', 1.3), lamp, m.all);
      const lens = new T.PerspectiveCamera(build.weapon ? 30 : 23, cv.width / cv.height, 1, 1000);
      lens.position.set(214, 92, 176);
      lens.lookAt(build.weapon ? 12 : 0, build.weapon ? 38 : 26, 0);
      gl.setPixelRatio(1);
      gl.setSize(cv.width, cv.height, false);
      gl.render(studio, lens);
      cv.getContext('2d').drawImage(canvas, 0, 0, cv.width, cv.height);
      m.dispose();
      resize();
    }

    return { cam, view, resize, reset, event, draw, portrait };
  }

  root.Render = { create };
})(globalThis);
