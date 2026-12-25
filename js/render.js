// Rendu 3D de l'arène (three.js). Lit l'état de Sim, ne le modifie jamais.
// La simulation est plane : son (x, y) devient (x, z) ici, et y est la hauteur.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { SIZE, WEAPONS, segRect } = root.Sim;
  const { rb, weld, std, MATS } = root.Models;
  const MID = SIZE / 2, TAU = Math.PI * 2;
  const TINTS = ['#2f8f88', '#d99a24', '#4a6fae', '#c65330'];
  const TALL = 96; // hauteur des conteneurs
  const HORIZON = '#f0b88c';
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)');

  // Cadrages. angle 0 = derrière le robot, pi = devant lui.
  // Dans les deux cas l'objectif est plus bas que ce qu'il vise : contre-plongée.
  const SHOTS = {
    combat: { angle: 0, dist: 170, side: 72, h: 58, ahead: 300, look: 82 },
    face: { angle: Math.PI - 0.62, dist: 165, side: 0, h: 20, ahead: 0, look: 47 },
  };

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

  function decor(scene) {
    const add = (geo, mat, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    };
    const sky = paint(4, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      [[0, '#174f5c'], [0.3, '#3d8088'], [0.44, '#d9b596'], [0.5, HORIZON], [1, HORIZON]].forEach(([k, v]) => g.addColorStop(k, v));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    add(new T.SphereGeometry(6000, 24, 32), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false }), MID, 0, MID);
    // Nuages : quelques ellipsoïdes aplatis, côté lumière.
    const cloud = new T.MeshBasicMaterial({ color: '#f6d3b4', fog: false });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + Math.sin(i * 7) * 0.1;
      const m = add(new T.SphereGeometry(1, 12, 8), cloud, MID + Math.cos(a) * 5200, 1300 + Math.sin(i * 5) * 520, MID + Math.sin(a) * 5200);
      m.scale.set(420 + Math.sin(i * 3) * 160, 62, 420);
    }

    const slab = paint(512, 512, (c, w) => {
      c.fillStyle = '#aaa49e';
      c.fillRect(0, 0, w, w);
      for (let i = 0; i < 9000; i++) {
        c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(40,30,40,.09)';
        c.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 3, 1 + Math.random() * 3);
      }
      c.strokeStyle = 'rgba(40,30,40,.13)';
      c.lineWidth = 5;
      for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(Math.random() * w, Math.random() * w); c.lineTo(Math.random() * w, Math.random() * w); c.stroke(); }
      c.fillStyle = '#6f6967';
      c.fillRect(0, 0, w, 7);
      c.fillRect(0, 0, 7, w);
    });
    slab.wrapS = slab.wrapT = T.RepeatWrapping;
    slab.repeat.set(12, 12);
    const floor = add(new T.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: slab, roughness: 0.9 }), MID, 0, MID);
    floor.receiveShadow = true;
    const line = new T.MeshStandardMaterial({ color: '#fffdf5', transparent: true, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    for (const r of [190, 720]) add(new T.RingGeometry(r - 8, r + 8, 96).rotateX(-Math.PI / 2), line, MID, 0.4, MID).receiveShadow = true;
    add(new T.PlaneGeometry(16, SIZE - 380).rotateX(-Math.PI / 2).translate(0, 0, 0), line, MID, 0.3, MID).receiveShadow = true;

    // Barrières rayées.
    const hazard = paint(256, 64, (c, w, h) => {
      c.fillStyle = '#f2c230';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1f1b20';
      for (let i = -1; i < 4; i++) { c.beginPath(); c.moveTo(i * 128, h); c.lineTo(i * 128 + 64, h); c.lineTo(i * 128 + 128, 0); c.lineTo(i * 128 + 64, 0); c.fill(); }
    });
    hazard.wrapS = T.RepeatWrapping;
    hazard.repeat.set(12, 1);
    const wall = new T.MeshStandardMaterial({ map: hazard, roughness: 0.6 }), cap = std('#35323a');
    const steps = std('#2b5f63', { roughness: 0.9 }), fascia = std('#17474b', { roughness: 0.9 });
    const ad = (text, bg, fg) => new T.MeshStandardMaterial({
      roughness: 0.6, map: paint(1024, 160, (c, w, h) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = fg;
        c.font = '104px "Bowlby One", Impact, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, w / 2, h / 2 + 8, w - 60);
      }),
    });
    const boards = [ad('BOT-TLE ROYALE', '#d83424', '#fffdf5'), ad('HUILE & FILS', '#fffdf5', '#12464a'), ad('BOULONS DUPONT', '#f2c230', '#1f1b20'), ad('GARAGE CENTRAL', '#4a6fae', '#fffdf5')];
    const fans = [[], []];
    for (let side = 0; side < 4; side++) {
      const g = new T.Group();
      g.position.set(MID, 0, MID);
      g.rotation.y = side * Math.PI / 2;
      scene.add(g);
      const put = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
      put(new T.BoxGeometry(SIZE + 40, 46, 20), wall, 0, 23, -MID - 10);
      put(new T.BoxGeometry(SIZE + 40, 8, 26), cap, 0, 50, -MID - 10);
      put(new T.BoxGeometry(SIZE + 300, 120, 20), fascia, 0, 60, -MID - 110);
      for (let i = 0; i < 4; i++) put(new T.PlaneGeometry(480, 75), boards[(i + side) % 4], (i - 1.5) * 580, 76, -MID - 99);
      for (let row = 0; row < 8; row++) {
        const y = 120 + row * 38, z = -MID - 140 - row * 52;
        put(new T.BoxGeometry(SIZE + 340 + row * 104, y, 52), steps, 0, y / 2, z);
        for (let x = -MID - 60 - row * 40; x < MID + 60 + row * 40; x += 34) {
          if (Math.random() < 0.24) continue;
          const v = new T.Vector3(x + Math.random() * 10, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), side * Math.PI / 2);
          fans[Math.random() < 0.5 ? 0 : 1].push([v.x + MID, v.y, v.z + MID, side * Math.PI / 2]);
        }
      }
      // Pylône d'éclairage dans l'angle.
      put(new T.CylinderGeometry(14, 22, 900, 10), cap, -MID - 330, 450, -MID - 330);
      const lamp = put(new T.BoxGeometry(260, 130, 24), cap, -MID - 330, 920, -MID - 330);
      lamp.rotation.y = Math.PI / 4;
      const bulb = new T.MeshBasicMaterial({ color: '#fff3cf', fog: false });
      for (let i = 0; i < 8; i++) {
        const b = new T.Mesh(new T.CircleGeometry(24, 16), bulb);
        b.position.set((i % 4 - 1.5) * 60, i < 4 ? 30 : -30, 13);
        lamp.add(b);
      }
    }
    // Le public : des robots aussi, deux groupes qui sautent en décalé.
    const body = weld([['a', rb(15, 24, 18, 4), [0, 12, 0]], ['a', rb(13, 12, 14, 4), [0, 31, 0]], ['a', new T.CylinderGeometry(1, 1, 9), [0, 40, 0]]])[0][1];
    const hues = ['#d83424', '#f2c230', '#fffdf5', '#4a6fae', '#e0679a', '#3f9a5b', '#8b4fb8', '#a9a6ad'].map((h) => new T.Color(h));
    const crowd = fans.map((list) => {
      const mesh = new T.InstancedMesh(body, new T.MeshStandardMaterial({ roughness: 0.7 }), list.length);
      const m = new T.Matrix4();
      list.forEach(([x, y, z, a], i) => {
        mesh.setMatrixAt(i, m.makeRotationY(a).setPosition(x, y, z));
        mesh.setColorAt(i, hues[Math.floor(Math.random() * hues.length)]);
      });
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    return { crowd };
  }

  function create(canvas) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    scene.fog = new T.Fog(HORIZON, 1100, 5200);
    const eye = new T.PerspectiveCamera(58, 1, 4, 14000);
    scene.add(new T.HemisphereLight('#cfe6ea', '#a08a7c', 1.75));
    const sun = new T.DirectionalLight('#ffe6c8', 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -620, right: 620, top: 620, bottom: -620, near: 100, far: 2400 });
    sun.shadow.normalBias = 1.2;
    scene.add(sun, sun.target);
    const { crowd } = decor(scene);

    let w = null, W = 1, H = 1, ratio = 1, slow = 0, clock = 0;
    const level = new T.Group(); // ce qui change à chaque partie
    scene.add(level);
    const bots = new Map(), loot = new Map();
    let parts = [];
    const cam = { x: MID, y: MID, yaw: 0, shake: 0, ...SHOTS.face };
    const tmp = new T.Object3D(), color = new T.Color(), vec = new T.Vector3();

    function swarm(geo, mat, max) {
      const m = new T.InstancedMesh(geo, mat, max);
      m.setColorAt(0, color.set('#fff'));
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    }
    const shots = swarm(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ toneMapped: false }), 400);
    const chips = swarm(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ roughness: 0.6 }), 400);
    const puffs = swarm(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), 300);
    const fire = swarm(new T.IcosahedronGeometry(1, 2), new T.MeshBasicMaterial({ toneMapped: false }), 80);

    // Zone : rideau rouge dégradé, liseré au sol, et cercle blanc de la zone suivante.
    const veil = paint(4, 128, (c, a, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      c.fillStyle = g;
      c.fillRect(0, 0, a, h);
    });
    const tube = new T.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0);
    const curtain = new T.Mesh(tube, new T.MeshBasicMaterial({ color: '#e8301c', map: veil, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false, fog: false }));
    const edge = new T.Mesh(tube, new T.MeshBasicMaterial({ color: '#ff4a30', side: T.DoubleSide }));
    const next = new T.Mesh(tube, new T.MeshBasicMaterial({ color: '#fffdf5', side: T.DoubleSide }));
    scene.add(curtain, edge, next);

    const podium = new T.Mesh(new T.CylinderGeometry(58, 66, 14, 40), std('#d83424'));
    podium.position.set(MID, 7, MID);
    podium.receiveShadow = podium.castShadow = true;
    scene.add(podium);

    const burnMat = new T.MeshBasicMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: paint(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
        g.addColorStop(0, 'rgba(25,18,22,.85)');
        g.addColorStop(0.6, 'rgba(25,18,22,.5)');
        g.addColorStop(1, 'rgba(25,18,22,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }),
    });
    const burnGeo = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const domeGeo = new T.SphereGeometry(1, 24, 16);
    const domeMat = new T.MeshStandardMaterial({ color: '#4fb4e6', emissive: '#2b86b8', transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.1 });
    const beamMat = Object.fromEntries([['soin', '#ff6a55'], ['bouclier', '#4fb4e6'], ['arme', '#ffd54a']].map(([k, c]) => [k, new T.MeshBasicMaterial({ color: c, map: veil, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false })]));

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
      } else if (sun.castShadow) sun.castShadow = false;
    }

    function tag() {
      const cv = document.createElement('canvas');
      cv.width = 320;
      cv.height = 88;
      const map = new T.CanvasTexture(cv);
      map.colorSpace = T.SRGBColorSpace;
      const s = new T.Sprite(new T.SpriteMaterial({ map, fog: false, toneMapped: false }));
      s.scale.set(96, 26.4, 1);
      let shown = '';
      return {
        s,
        set(name, k) {
          const key = name + Math.round(k * 50);
          if (key === shown) return;
          shown = key;
          const c = cv.getContext('2d');
          c.clearRect(0, 0, 320, 88);
          c.font = '700 40px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
          c.textAlign = 'center';
          c.lineWidth = 9;
          c.lineJoin = 'round';
          c.strokeStyle = c.fillStyle = '#1f1b20';
          c.strokeText(name, 160, 42, 300);
          c.fillRect(62, 58, 196, 22);
          c.fillStyle = '#fffdf5';
          c.fillText(name, 160, 42, 300);
          c.fillStyle = k > 0.4 ? '#fffdf5' : '#ff5a41';
          c.fillRect(67, 63, 186 * k, 12);
          map.needsUpdate = true;
        },
        dispose() { map.dispose(); s.material.dispose(); },
      };
    }

    function dress(r) {
      const m = Models.robot(r.type, r.color);
      m.dome = new T.Mesh(domeGeo, domeMat);
      m.dome.scale.set(r.radius * 1.75, m.head * 0.62, r.radius * 1.75);
      m.dome.position.y = m.head * 0.48;
      m.all.add(m.dome);
      if (!r.isPlayer && !r.hero) {
        m.tag = tag();
        m.tag.s.position.y = m.head + 24;
        m.all.add(m.tag.s);
      }
      scene.add(m.all);
      bots.set(r, m);
      return m;
    }

    function undress(r) {
      const m = bots.get(r);
      if (!m) return;
      scene.remove(m.all);
      m.dispose();
      if (m.tag) m.tag.dispose();
      bots.delete(r);
    }

    const boxes = new Map();
    function container(o) {
      const long = Math.max(o.w, o.h), deep = Math.min(o.w, o.h);
      const parts3 = [['body', new T.BoxGeometry(long - 6, TALL - 6, deep - 6), [0, TALL / 2, 0]]];
      for (let x = -long / 2 + 16; x < long / 2 - 12; x += 13) {
        for (const s of [-1, 1]) parts3.push(['body', new T.BoxGeometry(6, TALL - 16, 3), [x, TALL / 2, s * (deep / 2 - 2)]]);
        parts3.push(['body', new T.BoxGeometry(6, 3, deep - 14), [x, TALL - 2, 0]]);
      }
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          parts3.push(['frame', new T.BoxGeometry(8, TALL, 8), [a * (long / 2 - 4), TALL / 2, b * (deep / 2 - 4)]]);
          parts3.push(['frame', new T.BoxGeometry(long, 7, 7), [0, a > 0 ? TALL - 3.5 : 3.5, b * (deep / 2 - 3.5)]]);
          parts3.push(['steel', new T.CylinderGeometry(1.6, 1.6, TALL - 18, 8), [a * (long / 2 - 1), TALL / 2, b * 8]]);
        }
        parts3.push(['frame', new T.BoxGeometry(7, 7, deep), [a * (long / 2 - 3.5), TALL - 3.5, 0]]);
      }
      if (!boxes.has(o.tint)) boxes.set(o.tint, { body: std(TINTS[o.tint], { roughness: 0.6 }), frame: std(new T.Color(TINTS[o.tint]).multiplyScalar(0.55)), steel: MATS.steel });
      const g = new T.Group();
      for (const [mat, geo] of weld(parts3)) {
        const m = new T.Mesh(geo, boxes.get(o.tint)[mat]);
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      }
      g.position.set(o.x + o.w / 2, 0, o.y + o.h / 2);
      if (o.h > o.w) g.rotation.y = Math.PI / 2;
      level.add(g);
    }

    function reset(world) {
      w = world;
      parts = [];
      for (const r of [...bots.keys()]) undress(r);
      for (const g of loot.values()) scene.remove(g);
      loot.clear();
      level.traverse((m) => { if (m.geometry && m.geometry !== burnGeo) m.geometry.dispose(); });
      level.clear();
      for (const o of w.obstacles) if (!o.hidden) container(o);
      fx.textContent = '';
    }

    const fx = document.getElementById('fx');
    function floatText(e) {
      vec.set(e.x, 95, e.y).project(eye);
      if (vec.z > 1 || Math.abs(vec.x) > 1 || Math.abs(vec.y) > 1) return;
      const s = document.createElement('span');
      s.textContent = Math.round(e.amount);
      if (e.amount > 25) s.className = 'big';
      s.style.left = `${(vec.x + 1) * 50 + (Math.random() - 0.5) * 3}%`;
      s.style.top = `${(1 - vec.y) * 50}%`;
      fx.append(s);
      setTimeout(() => s.remove(), 700);
    }

    function burst(kind, x, y, h, n, o) {
      for (let i = 0; i < n; i++) {
        const a = o.a === undefined ? Math.random() * TAU : o.a + (Math.random() - 0.5) * 1.6;
        const v = o.v * (0.3 + Math.random() * 0.7);
        parts.push({ kind, x, y: h, z: y, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up || 0) * (0.4 + Math.random() * 0.6), t: 0, life: o.life * (0.6 + Math.random() * 0.4), size: o.size * (0.5 + Math.random() * 0.7), color: Array.isArray(o.color) ? o.color[i % o.color.length] : o.color, spin: Math.random() * 9 });
      }
    }
    const flare = (x, y, h, size, life, c) => parts.push({ kind: 'fire', x, y: h, z: y, vx: 0, vy: 0, vz: 0, t: 0, life, size, color: c, spin: 0 });

    function shake(x, y, k) {
      if (!calm.matches) cam.shake = Math.min(12, cam.shake + k * Math.max(0, 1 - Math.hypot(x - cam.x, y - cam.y) / 700));
    }

    // Position 3D de la bouche du canon.
    function muzzle(r) {
      const m = bots.get(r);
      if (!m) return null;
      const [gx, gy, gz] = m.gunAt, c = Math.cos(r.aim), s = Math.sin(r.aim), f = gx + (r.weapon === 'rail' ? 50 : 32);
      return { x: r.x + c * f - s * gz, y: r.y + s * f + c * gz, h: gy };
    }

    function event(e) {
      const { x, y } = e;
      if (e.type === 'shot') {
        const m = muzzle(e.src);
        if (m) {
          flare(m.x, m.y, m.h, e.weapon === 'mitraille' ? 8 : 13, 0.07, e.weapon === 'rail' ? '#7de3f4' : '#ffd36b');
          if (e.weapon !== 'mitraille') burst('puff', m.x, m.y, m.h, 2, { v: 30, up: 30, life: 0.35, size: 6, color: '#e9e2da' });
        }
      } else if (e.type === 'spark') burst('chip', x, y, 42, 6, { a: e.a, v: 260, up: 160, life: 0.35, size: 4, color: '#ffe28a' });
      else if (e.type === 'hit') {
        burst('chip', x, y, 48, 6, { v: 230, up: 220, life: 0.45, size: 5, color: e.shield ? '#4fb4e6' : ['#ffd54a', '#a9a6ad'] });
        if (e.src && e.src.isPlayer && e.target !== e.src) floatText(e);
        if (e.target.isPlayer) shake(x, y, Math.min(5, e.amount * 0.25));
      } else if (e.type === 'dash') burst('puff', x, y, 8, 9, { v: 90, up: 40, life: 0.5, size: 12, color: '#e9e2da' });
      else if (e.type === 'pickup') burst('chip', x, y, 30, 12, { v: 130, up: 260, life: 0.6, size: 5, color: '#fffdf5' });
      else if (e.type === 'boom' || e.type === 'death') {
        const R = e.r || 95;
        flare(x, y, 34, R * 0.75, 0.3, '#ff8a2e');
        flare(x, y, 40, R * 0.5, 0.24, '#fff0b0');
        burst('puff', x, y, 40, 14, { v: 150, up: 150, life: 1.1, size: 24, color: ['#4c464e', '#6d666e', '#ff8a2e'] });
        burst('chip', x, y, 40, 16, { v: 330, up: 420, life: 0.95, size: 11, color: e.robot ? [e.robot.color, '#35323a', '#a9a6ad'] : ['#ff8a2e', '#35323a'] });
        shake(x, y, 9);
        const b = new T.Mesh(burnGeo, burnMat);
        b.scale.setScalar(R * 0.8);
        b.position.set(x, 0.8, y);
        level.add(b);
        if (e.robot) undress(e.robot);
      }
    }

    function put(mesh, i, x, y, z, sx, sy, sz, ry, rz, c) {
      if (i >= mesh.instanceMatrix.count) return;
      tmp.position.set(x, y, z);
      tmp.rotation.set(0, ry, rz);
      tmp.scale.set(sx, sy, sz);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      mesh.setColorAt(i, color.set(c));
    }
    function flush(mesh, n) {
      mesh.count = Math.min(n, mesh.instanceMatrix.count);
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }

    function drawParts(dt) {
      parts = parts.filter((p) => (p.t += dt) < p.life);
      const n = { chip: 0, puff: 0, fire: 0 };
      for (const p of parts) {
        const k = p.t / p.life;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.kind === 'chip') {
          p.vy -= 900 * dt;
          if (p.y < 2) { p.y = 2; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; }
        } else { p.vx *= 1 - 3 * dt; p.vz *= 1 - 3 * dt; }
        let s = p.kind === 'chip' ? p.size * (1 - k * k) : p.kind === 'puff' ? p.size * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.75)) * 1.4 : p.size * (0.5 + 0.5 * Math.sqrt(k)) * (1 - k ** 4);
        // Rien de gros juste devant l'objectif.
        const near = Math.hypot(p.x - eye.position.x, p.y - eye.position.y, p.z - eye.position.z);
        s *= Math.max(0, Math.min(1, (near - 50) / 130));
        const mesh = { chip: chips, puff: puffs, fire }[p.kind];
        put(mesh, n[p.kind]++, p.x, p.y, p.z, s, p.kind === 'chip' ? s * 0.4 : s, p.kind === 'chip' ? s * 0.7 : s, p.spin + p.t * 6, p.spin * p.t, p.color);
      }
      flush(chips, n.chip);
      flush(puffs, n.puff);
      flush(fire, n.fire);
    }

    const LOOK = { canon: [11, 3, '#ffd36b'], mitraille: [13, 2, '#ffe9a8'], pompe: [8, 3, '#ffd36b'], rail: [60, 2.6, '#7de3f4'], roquette: [14, 5.5, '#ff5a3c'] };
    function drawBullets(alpha, dt) {
      let n = 0;
      for (const b of w.bullets) {
        const gone = WEAPONS[b.weapon].range - b.left;
        if (gone < 36) continue; // encore dans le robot qui tire
        const m = bots.get(b.owner);
        const [, gy, gz] = m ? m.gunAt : [0, 43, 0];
        // Part du canon tenu à droite, puis rejoint la trajectoire réelle.
        const off = gz * Math.max(0, 1 - gone / 240);
        const x = b.px + (b.x - b.px) * alpha - Math.sin(b.a) * off, z = b.py + (b.y - b.py) * alpha + Math.cos(b.a) * off;
        const [len, r, c] = LOOK[b.weapon];
        put(shots, n++, x, gy, z, len, r, r, -b.a, 0, c);
        if (b.weapon === 'roquette' && Math.random() < dt * 50) burst('puff', x, z, gy, 1, { v: 15, up: 20, life: 0.6, size: 7, color: '#e9e2da' });
      }
      flush(shots, n);
    }

    function drawBot(r, alpha) {
      const m = bots.get(r) || dress(r);
      const x = r.px + (r.x - r.px) * alpha, z = r.py + (r.y - r.py) * alpha;
      const v = Math.hypot(r.vx, r.vy);
      m.all.position.set(x, r.hero ? 14 : 0, z);
      m.base.rotation.y = -r.body;
      m.top.rotation.y = -r.aim;
      const t = clock * (v > 30 ? 17 : 3) + r.id;
      m.top.position.y = calm.matches ? 0 : Math.sin(t) * (v > 30 ? 1.3 : 0.7);
      m.top.rotation.z = r.dashT > 0 ? -0.22 : 0;
      m.wings.forEach((g, i) => { g.rotation.x = (i ? -1 : 1) * (0.35 + (calm.matches ? 0 : Math.sin(clock * 70) * 0.35)); });
      m.hold(r.weapon);
      m.recoil(Math.max(0, Math.min(1, r.cool / WEAPONS[r.weapon].rate)) ** 3);
      m.paint.emissive.set(r.flash > 0 ? '#c9c2b8' : '#000');
      m.dome.visible = r.shield > 0;
      if (m.tag) {
        m.tag.set(r.name, r.hp / r.maxHp);
        // Lisible de loin sans être énorme de près.
        const d = Math.hypot(x - eye.position.x, z - eye.position.z), k = Math.max(0.5, Math.min(2.6, d / 420));
        m.tag.s.scale.set(96 * k, 26.4 * k, 1);
        m.tag.s.position.y = m.head + 8 + 13 * k;
        m.tag.s.visible = d < 1300 && !podium.visible;
      }
      return m;
    }

    function drawLoot() {
      for (const p of w.pickups) {
        let g = loot.get(p.id);
        if (!g) {
          g = new T.Group();
          const beam = new T.Mesh(tube, beamMat[p.kind === 'soin' || p.kind === 'bouclier' ? p.kind : 'arme']);
          beam.scale.set(11, 190, 11);
          beam.position.y = -28;
          g.add(Models.pickup(p.kind), beam);
          g.position.set(p.x, 28, p.y);
          g.live = true;
          scene.add(g);
          loot.set(p.id, g);
        }
        g.children[0].position.y = calm.matches ? 0 : Math.sin(clock * 2.6 + p.id) * 4;
        g.children[0].rotation.y = clock * 1.3 + p.id;
        g.children[1].visible = Math.hypot(p.x - eye.position.x, p.y - eye.position.z) > 230;
      }
      if (loot.size === w.pickups.length) return;
      const ids = new Set(w.pickups.map((p) => p.id));
      for (const [id, g] of loot) if (!ids.has(id)) { scene.remove(g); loot.delete(id); }
    }

    // Part du recul de caméra possible avant un conteneur ou la barrière.
    function reach(dx, dy) {
      let t = 1;
      for (const o of w.obstacles) if (!o.hidden) t = Math.min(t, segRect(cam.x, cam.y, dx, dy, o, 9));
      for (const [p, d] of [[cam.x, dx], [cam.y, dy]]) {
        if (p + d < 8) t = Math.min(t, (8 - p) / d);
        if (p + d > SIZE - 8) t = Math.min(t, (SIZE - 8 - p) / d);
      }
      return t;
    }

    // De face, garde le 3/4 habituel, ou prend l'angle dégagé le plus proche.
    let faceAngle = SHOTS.face.angle;
    function pickFace(dist) {
      const room = (a) => reach(-Math.cos(cam.yaw + a) * dist, -Math.sin(cam.yaw + a) * dist);
      if (room(faceAngle) > 0.6) return;
      let best = 0;
      for (const off of [-0.62, 0.62, -0.2, 0.2, -1.1, 1.1, -1.7, 1.7, 2.6]) {
        const k = room(Math.PI + off);
        if (k > best + 0.05) { best = k; faceAngle = Math.PI + off; }
      }
    }

    // focus : robot suivi ; yaw : direction de visée ; shot : clé de SHOTS ;
    // alpha : avancement entre deux pas de simulation ; area : partie visible de l'écran.
    function draw({ focus, yaw, shot, alpha, dt, area, hero, cut }) {
      clock += dt;
      adapt(dt);
      for (const r of w.robots) if (r.alive) drawBot(r, alpha);
      for (const r of [...bots.keys()]) if (r.hero && r !== hero) undress(r);
      if (hero) drawBot(hero, 1);
      podium.visible = !!hero;
      drawLoot();
      drawBullets(alpha, dt);
      drawParts(dt);
      crowd.forEach((m, i) => { m.position.y = calm.matches ? 0 : Math.abs(Math.sin(clock * 4 + i * 1.6)) * 7; });

      const z = w.zone, zr = Math.max(0.01, z.r);
      curtain.visible = edge.visible = !hero;
      next.visible = !hero && z.nr > 0;
      curtain.position.set(z.x, 0, z.y);
      curtain.scale.set(zr, 230, zr);
      edge.position.copy(curtain.position);
      edge.scale.set(zr, 5, zr);
      next.position.set(z.nx, 0, z.ny);
      next.scale.set(z.nr || 1, 2.5, z.nr || 1);

      // Caméra : les réglages glissent d'un cadrage à l'autre.
      const fit = shot === 'face' && area ? Math.max(1, (H / area.h) * 0.85, (H / area.w) * 0.75) : W < H ? 1.35 : 1;
      if (shot === 'face') pickFace(SHOTS.face.dist * fit);
      else faceAngle = SHOTS.face.angle;
      const goal = shot === 'face' ? { ...SHOTS.face, angle: faceAngle } : SHOTS[shot], own = focus.isPlayer || focus.hero;
      const k = cut ? 1 : 1 - Math.exp(-3.6 * dt), kp = cut || own ? 1 : 1 - Math.exp(-5 * dt);
      for (const f in goal) cam[f] += (goal[f] - cam[f]) * k;
      cam.x += (focus.px + (focus.x - focus.px) * alpha - cam.x) * kp;
      cam.y += (focus.py + (focus.y - focus.py) * alpha - cam.y) * kp;
      cam.yaw += Math.atan2(Math.sin(yaw - cam.yaw), Math.cos(yaw - cam.yaw)) * kp;
      cam.shake *= Math.exp(-8 * dt);
      const lift = focus.hero ? 14 : 0;
      // Une zone visible étroite éloigne la caméra pour que le robot y tienne.
      const across = W < H ? cam.side * 0.8 : cam.side;
      const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), a = cam.yaw + cam.angle;
      const dx = -Math.cos(a) * cam.dist * fit - s * across, dy = -Math.sin(a) * cam.dist * fit + c * across;
      const t = Math.max(0.05, reach(dx, dy));
      const j = () => (Math.random() - 0.5) * cam.shake;
      // Collée à un mur, la caméra passe au-dessus du robot au lieu d'y entrer.
      eye.position.set(cam.x + dx * t + j(), cam.h + lift + (1 - t) * 70 + j(), cam.y + dy * t + j());
      const side = across * t;
      eye.lookAt(cam.x + c * cam.ahead - s * side, cam.look + lift, cam.y + s * cam.ahead + c * side);
      eye.aspect = W / H;
      eye.fov = W < H ? 68 : 58;
      if (area) eye.setViewOffset(W, H, W / 2 - (area.x + area.w / 2), H / 2 - (area.y + area.h / 2), W, H);
      else eye.clearViewOffset();
      eye.updateProjectionMatrix();
      const me = bots.get(focus);
      if (me) me.all.visible = Math.hypot(dx, dy) * t > 34;

      sun.target.position.set(cam.x + c * cam.ahead, 0, cam.y + s * cam.ahead);
      sun.position.copy(sun.target.position).add(vec.set(720, 760, 140));
      gl.render(scene, eye);
    }

    // Point de l'arène (hauteur h) vers les pixels de l'écran.
    function toScreen(x, y, h) {
      vec.set(x, h, y).project(eye);
      return { x: ((vec.x + 1) / 2) * W, y: ((1 - vec.y) / 2) * H };
    }

    // Vignettes du menu, dessinées avec le même éclairage que le jeu.
    function portrait(cv, type, hue) {
      const studio = new T.Scene(), m = Models.robot(type, hue);
      studio.background = new T.Color('#c9b9a8');
      const key = new T.DirectionalLight('#ffe6c8', 2.4);
      key.position.set(120, 120, 20);
      m.hold('canon');
      m.top.rotation.y = 0.15;
      studio.add(new T.HemisphereLight('#cfe6ea', '#8f7768', 2), key, m.all);
      const lens = new T.PerspectiveCamera(30, 1, 1, 1000);
      lens.position.set(172, 26, 112);
      lens.lookAt(0, 45, 0);
      gl.setPixelRatio(1);
      gl.setSize(cv.width, cv.height, false);
      gl.render(studio, lens);
      cv.getContext('2d').drawImage(canvas, 0, 0, cv.width, cv.height);
      m.dispose();
      resize();
    }

    function minimap(cv, yaw) {
      const m = cv.getContext('2d'), n = cv.width, k = n / SIZE, z = w.zone;
      m.fillStyle = '#b7b2ac';
      m.fillRect(0, 0, n, n);
      m.fillStyle = '#6d6a70';
      for (const o of w.obstacles) m.fillRect(o.x * k, o.y * k, o.w * k, o.h * k);
      m.beginPath();
      m.rect(0, 0, n, n);
      m.arc(z.x * k, z.y * k, Math.max(0, z.r * k), 0, TAU);
      m.fillStyle = 'rgba(216,52,36,.6)';
      m.fill('evenodd');
      m.lineWidth = 3;
      m.strokeStyle = '#fffdf5';
      m.beginPath();
      m.arc(z.nx * k, z.ny * k, z.nr * k, 0, TAU);
      m.stroke();
      const p = w.player;
      if (!p || !p.alive) return;
      m.save();
      m.translate(p.x * k, p.y * k);
      m.rotate(yaw);
      m.fillStyle = 'rgba(255,253,245,.55)';
      m.beginPath();
      m.moveTo(0, 0);
      m.arc(0, 0, 58, -0.5, 0.5);
      m.fill();
      m.fillStyle = p.color;
      m.strokeStyle = '#1f1b20';
      m.beginPath();
      m.moveTo(14, 0); m.lineTo(-9, 9); m.lineTo(-5, 0); m.lineTo(-9, -9); m.closePath();
      m.fill();
      m.stroke();
      m.restore();
    }

    return { cam, resize, reset, event, draw, minimap, portrait, toScreen };
  }

  root.Render = { create };
})(globalThis);
