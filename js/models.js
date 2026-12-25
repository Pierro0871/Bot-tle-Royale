// Robots de combat en 3D, assemblés à partir de formes simples.
// Repère d'un modèle : l'avant est vers +x, le haut vers +y, la droite vers +z.
(function (root) {
  'use strict';
  const T = root.THREE;
  const PI = Math.PI, HALF = PI / 2;
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.25, ...o });
  const MATS = {
    dark: std('#26242b', { roughness: 0.7 }),
    tyre: std('#17151a', { roughness: 0.95, metalness: 0 }),
    steel: std('#a4a3a8', { roughness: 0.32, metalness: 0.85 }),
    blade: std('#e6e7ec', { roughness: 0.3, metalness: 0.55 }),
    rust: std('#6a5a50', { roughness: 0.7, metalness: 0.6 }),
    yellow: std('#f2c230'),
    white: std('#eeeae2'),
    red: std('#e4402b'),
    chrome: std('#d9dade', { roughness: 0.12, metalness: 0.95 }),
    glass: std('#0d0d14', { roughness: 0.08, metalness: 0.3 }),
    toast: std('#a9622a', { roughness: 0.95, metalness: 0 }),
    crumb: std('#e9b56c', { roughness: 0.95, metalness: 0 }),
    grass: std('#5fae3a', { roughness: 0.9, metalness: 0 }),
    eye: new T.MeshBasicMaterial({ color: '#8ff4ff' }),
    led: new T.MeshBasicMaterial({ color: '#9dffcf' }),
  };

  // Profil 2D (points x, y) extrudé en largeur, centré sur z = 0.
  function slab(points, depth, bevel = 1.5, round = 1) {
    const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    return new T.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: round }).translate(0, 0, -(depth / 2 - bevel));
  }
  const rb = (w, h, d, r = 1.5) => slab([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, r);
  const cyl = (r, h, r2 = r, n = 20) => new T.CylinderGeometry(r2, r, h, n);

  // Disque à dents inclinées, axe z, percé d'un moyeu.
  function sawBlade(r, teeth, depth) {
    const s = new T.Shape();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * PI * 2, b = ((i + 0.75) / teeth) * PI * 2;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
      s.lineTo(Math.cos(b) * r, Math.sin(b) * r);
    }
    s.closePath();
    for (let i = 0; i < 5; i++) {
      const h = new T.Path(), a = (i / 5) * PI * 2;
      h.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.13, 0, PI * 2, true);
      s.holes.push(h);
    }
    return new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -depth / 2);
  }

  // Regroupe les pièces par matériau pour limiter les appels de dessin.
  function weld(parts) {
    const by = new Map(), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    for (const [mat, geo, [x, y, z], rot = [0, 0, 0], sc = [1, 1, 1]] of parts) {
      m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(...rot)), new T.Vector3(...sc));
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
      if (!by.has(mat)) by.set(mat, []);
      by.get(mat).push(g);
    }
    return [...by].map(([mat, list]) => {
      const out = new T.BufferGeometry();
      for (const name of ['position', 'normal']) {
        const data = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
        let i = 0;
        for (const g of list) { data.set(g.attributes[name].array, i); i += g.attributes[name].array.length; }
        out.setAttribute(name, new T.BufferAttribute(data, 3));
      }
      return [mat, out];
    });
  }

  const cache = new Map();
  function piece(key, build, own = {}) {
    if (!cache.has(key)) cache.set(key, weld(build()));
    const g = new T.Group();
    for (const [mat, geo] of cache.get(key)) {
      const m = new T.Mesh(geo, own[mat] || MATS[mat]);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }

  const both = (f) => [...f(-1), ...f(1)];
  const bolts = (list) => list.map(([x, y, z, rx = 0, rz = 0]) => ['steel', cyl(1.5, 1.6, 1.5, 6), [x, y, z], [rx, 0, rz]]);
  const wheel = (r, w) => () => [
    ['tyre', cyl(r, w), [0, 0, 0], [HALF, 0, 0]],
    ...Array.from({ length: 10 }, (_, i) => ['tyre', rb(3, 2.4, w + 0.6, 0.4), [Math.cos(i * PI / 5) * r, Math.sin(i * PI / 5) * r, 0], [0, 0, i * PI / 5 + HALF]]),
    ['steel', cyl(r * 0.55, w + 1.5), [0, 0, 0], [HALF, 0, 0]],
    ...Array.from({ length: 5 }, (_, i) => ['dark', cyl(r * 0.1, w + 2.4, r * 0.1, 6), [Math.cos(i * PI * 0.4) * r * 0.36, Math.sin(i * PI * 0.4) * r * 0.36, 0], [HALF, 0, 0]]),
  ];

  // Boîte aux arêtes arrondies, avec un ombrage lisse.
  function soft(w, h, d, r = 4, n = 3) {
    r = Math.min(r, w / 2, h / 2, d / 2);
    const s = 2 * n + 1, g = new T.BoxGeometry(2, 2, 2, s, s, s), p = g.attributes.position, q = g.attributes.normal, v = new T.Vector3();
    const half = [w / 2 - r, h / 2 - r, d / 2 - r];
    for (let i = 0; i < p.count; i++) {
      const c = [p.getX(i), p.getY(i), p.getZ(i)].map((t) => {
        const k = Math.round(((t + 1) / 2) * s);
        return k <= n ? [-1, -(1 - k / n)] : [1, (k - n - 1) / n];
      });
      v.set(c[0][1], c[1][1], c[2][1]).normalize();
      p.setXYZ(i, c[0][0] * half[0] + v.x * r, c[1][0] * half[1] + v.y * r, c[2][0] * half[2] + v.z * r);
      q.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  // Pièce de révolution autour de la verticale ; points [rayon, hauteur] du bas vers le haut.
  const spin = (points, n = 40) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), n);
  const ball = (r) => new T.SphereGeometry(r, 18, 12);
  const ring = (r, t, arc = PI * 2) => new T.TorusGeometry(r, t, 8, 36, arc);
  const pipe = (points, r) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 20, r, 8);

  // Regard : visière noire et deux yeux lumineux, sourcils froncés.
  const face = (x, y, w, tilt = 0, size = 1) => [
    ['glass', soft(6, 14 * size, w, 4), [x, y, 0], [0, 0, tilt]],
    ...both((s) => [['eye', soft(2.4, 6.4 * size, 7.5 * size, 1.2), [x + 2.6 * Math.cos(tilt), y + 0.4 + 2.6 * Math.sin(tilt), s * w * 0.24], [s * 0.32, 0, tilt]]]),
  ];

  // front : face avant ; top : pivot des armes de toit ; kit : place de l'outil ; deck : hauteur du toit.
  const BASE = {
    aspirateur: {
      front: 34, top: [-6, 33], kit: [-22, 20], deck: 21, wheels: [10, 9, [[-6, 31], [-6, -31]]],
      body: () => [
        ['dark', spin([[0, 4], [30, 4], [34, 7], [34.6, 12], [33, 14]]), [0, 0, 0]],
        ['paint', spin([[33, 11], [35, 13], [35, 16], [33.4, 19.4], [30, 20.8], [0, 21]]), [0, 0, 0]],
        ['white', ring(27, 1.1), [0, 20.7, 0], [HALF, 0, 0]],
        ['white', spin([[16, 20.6], [16, 21.6], [15, 22], [0, 22]]), [-6, 0, 0]],
        ['dark', spin([[10.5, 21], [10.5, 26], [9.5, 27.4], [0, 27.6]], 28), [-6, 0, 0]],
        ['led', ring(10.6, 0.7), [-6, 24, 0], [HALF, 0, 0]],
        ['dark', ring(34.4, 2.4, PI * 0.9), [0, 9, 0], [HALF, 0, PI * 0.05 - HALF]],
        ...face(31, 15, 32, 0.12),
        ...both((s) => [['led', soft(5, 1.4, 2.6, 0.7), [14, 21.4, s * 8]], ['dark', cyl(6, 3), [23, 2.5, s * 23]]]),
      ],
      extra: () => [...[0, 1, 2].map((i) => ['yellow', rb(15, 0.8, 1.8, 0.2), [Math.cos(i * 2.1) * 8, 0, -Math.sin(i * 2.1) * 8], [0, i * 2.1, 0]])],
      extras: [[25, 2, 25], [25, 2, -25]],
      live: (m, b, dt) => m.extras.forEach((g, i) => { g.rotation.y += dt * (i ? 13 : -13); }),
    },
    tondeuse: {
      front: 38, top: [-14, 41], kit: [-31, 28], deck: 30, wheels: [15, 11, [[-22, 33], [-22, -33]]], small: [9, 8, [[24, 31], [24, -31]]],
      body: () => [
        ['dark', soft(74, 11, 56, 5), [1, 11, 0]],
        ['paint', slab([[-36, 12], [30, 12], [37, 15], [36, 20], [16, 28], [-12, 31], [-32, 30], [-37, 24]], 50, 4, 3), [0, 0, 0]],
        ['white', slab([[-30, 30.4], [-12, 31.4], [15, 28.6], [15, 29.6], [-12, 32.4], [-30, 31.4]], 13, 0.5), [0, 0, 0]],
        ['dark', soft(20, 3, 30, 1.4), [-22, 31, 0]],
        ...[-29, -23, -17].map((x) => ['steel', rb(2, 1, 24, 0.3), [x, 32.8, 0]]),
        ['yellow', cyl(8, 2.4), [6, 31, 0], [0, 0, -0.2]], ['red', cyl(6, 6), [6.4, 33, 0], [0, 0, -0.2]],
        ...face(33.5, 20.5, 36, 0.42, 0.95),
        ...both((s) => [
          ['paint', slab([[-38, 17], [-34, 30], [-12, 30], [-6, 17], [-12, 27], [-32, 27]], 13, 1.2, 2), [0, 3, s * 32]],
          ['yellow', soft(4, 3, 8, 1.4), [38, 13, s * 17]],
        ]),
        ['dark', pipe([[-34, 26, 19], [-46, 40, 19], [-46, 42, 0], [-46, 40, -19], [-34, 26, -19]], 1.8)  , [0, 0, 0]],
        ...[[30, 3, 12], [22, 3, -8], [10, 3, 20], [33, 3, -18]].map(([x, y, z], i) => ['grass', new T.ConeGeometry(1.3, 7, 4), [x, y, z], [0.4 * (i - 1), 0, -0.5]]),
      ],
    },
    grillepain: {
      front: 28, top: [2, 53], kit: [-22, 40], deck: 42, wheels: [10, 9, [[-15, 27], [-15, -27], [15, 27], [15, -27]]],
      body: () => [
        ['dark', soft(58, 9, 44, 4), [0, 10, 0]],
        ['chrome', soft(56, 32, 40, 10, 5), [0, 27, 0]],
        ...both((s) => [
          ['paint', soft(44, 24, 6, 3, 4), [0, 26, s * 20]],
          ['white', soft(24, 3, 1.6, 0.7), [0, 26, s * 23.2]], ['white', soft(16, 3, 1.6, 0.7), [0, 20.5, s * 23.2]], ['white', soft(16, 3, 1.6, 0.7), [0, 31.5, s * 23.2]],
          ['dark', soft(36, 3, 8, 1.4), [0, 42.4, s * 8]],
        ]),
        ['paint', soft(6, 27, 34, 3), [26, 26, 0]], ['paint', soft(6, 27, 34, 3), [-26, 26, 0]],
        ...face(28, 29, 28, 0, 1),
        ['steel', cyl(4, 3), [29.6, 16, 9], [0, 0, HALF]], ['steel', cyl(4, 3), [29.6, 16, -9], [0, 0, HALF]],
        ['dark', soft(2, 20, 4, 1), [-29, 27, 0]], ['red', soft(9, 5, 12, 2), [-32, 32, 0]],
        ['dark', pipe([[-28, 14, 12], [-40, 8, 16], [-44, 4, 6], [-54, 3, 12]], 1.6), [0, 0, 0]],
        ['dark', soft(8, 5, 7, 2), [-56, 3, 13]], ['steel', cyl(0.8, 6), [-62, 3, 11], [0, 0, HALF]], ['steel', cyl(0.8, 6), [-62, 3, 15], [0, 0, HALF]],
      ],
      extra: () => [['toast', soft(26, 22, 4.4, 2.2), [0, 0, 0]], ['crumb', soft(22, 18, 4.8, 2), [0, 0, 0]]],
      extras: [[0, 38, 8], [0, 38, -8]],
      // Les tartines sautent à chaque choc.
      live: (m, b, dt) => {
        if (b.flash > 0) m.pop = 1;
        m.pop = Math.max(0, (m.pop || 0) - dt * 1.6);
        m.extras.forEach((g, i) => { g.position.y = 38 + Math.sin(m.pop * PI) * (18 + i * 7); });
      },
    },
    voiture: {
      front: 38, top: [-10, 45], kit: [-27, 28], deck: 34, wheels: [15, 13, [[-23, 31], [-23, -31]]], small: [13, 11, [[25, 31], [25, -31]]],
      body: () => [
        ['dark', soft(76, 6, 36, 3), [0, 11, 0]],
        ['paint', slab([[-36, 12], [36, 11], [41, 15], [38, 20], [14, 25], [-30, 27], [-37, 22]], 36, 5, 4), [0, 0, 0]],
        ['glass', slab([[-22, 25], [13, 23], [2, 35], [-14, 36.5]], 27, 4, 3), [0, 0, 0]],
        ['paint', slab([[-17, 34], [2, 33.4], [1, 36], [-14, 37]], 25, 1.4, 3), [0, 0.6, 0]],
        ...both((s) => [
          ['white', slab([[13, 24.6], [37, 19.6], [37, 20.8], [13, 25.8]], 5, 0.4), [0, 0.4, s * 6]],
          ['dark', soft(4, 14, 3, 1), [-34, 32, s * 13]],
          ['steel', pipe([[-26, 15, s * 8], [-38, 15, s * 8], [-45, 19, s * 8]], 2.8), [0, 0, 0]],
          ['steel', cyl(1.6, 26), [25, 13, s * 18], [HALF, 0, 0]], ['steel', cyl(1.6, 26), [-23, 15, s * 18], [HALF, 0, 0]],
          ['yellow', cyl(3.4, 11), [19, 21, s * 19], [0.7 * s, 0, 0]],
          ['white', cyl(7, 1), [-4, 19, s * 18.3], [HALF, 0, 0]],
        ]),
        ['paint', soft(13, 2.6, 50, 1.2), [-37, 40, 0], [0, 0, 0.2]], ...both((s) => [['white', soft(15, 8, 2, 0.9), [-37, 40, s * 25]]]),
        ...face(39, 16.5, 30, 0.1, 0.8),
        ['dark', soft(5, 5, 40, 2), [43, 9, 0]],
        ['steel', cyl(0.6, 34), [-20, 44, 9], [0, 0, 0.12]], ['red', ball(2.4), [-22, 61, 9]],
      ],
    },
    demineur: {
      front: 38, top: [-6, 45], kit: [-28, 30], deck: 31, wheels: [12, 11, [[-26, 33], [-26, -33], [0, 33], [0, -33], [26, 33], [26, -33]]],
      body: () => [
        ['dark', soft(74, 14, 46, 5), [0, 14, 0]],
        ['paint', slab([[-37, 17], [36, 17], [38, 21], [26, 31], [-32, 32], [-38, 27]], 48, 3.5, 3), [0, 0, 0]],
        ['steel', soft(30, 4, 34, 1.6), [-8, 32, 0]],
        ...bolts([[-20, 34.4, 13], [-20, 34.4, -13], [4, 34.4, 13], [4, 34.4, -13]]),
        ...both((s) => [
          ['dark', soft(64, 3, 13, 1.4), [0, 28, s * 32]],
          ...[-24, -12, 0, 12, 24].map((x) => ['yellow', slab([[-3, 0], [2, 0], [5, 3.4], [0, 3.4]], 1, 0.2), [x, 26.2, s * 38.6]]),
          ['white', soft(9, 5, 5, 2), [30, 28, s * 17]], ['led', cyl(2, 1), [35, 28, s * 17], [0, 0, HALF]],
        ]),
        // Tête à deux objectifs sur un cou.
        ['steel', cyl(3, 16), [16, 38, 0]], ['dark', ball(4.4), [16, 46, 0]],
        ...both((s) => [
          ['paint', cyl(8, 15, 7), [18, 51, s * 8.4], [0, 0, -HALF]], ['dark', cyl(8.6, 4), [25, 51, s * 8.4], [0, 0, HALF]],
          ['glass', cyl(6.8, 1), [27.2, 51, s * 8.4], [0, 0, HALF]], ['eye', cyl(4, 1), [27.8, 51, s * 8.4], [0, 0, HALF]],
          ['paint', soft(12, 2.2, 15, 1), [20, 59.6, s * 8.4], [s * 0.28, 0, -0.1]],
        ]),
        ['steel', cyl(0.7, 30), [-32, 46, -16], [0, 0, 0.15]], ['red', ball(2), [-34.2, 61, -16]],
      ],
    },
    poubelle: {
      front: 28, top: [-2, 60], kit: [-22, 50], deck: 50, wheels: [13, 9, [[-17, 28], [-17, -28]]], small: [8, 7, [[17, 24], [17, -24]]],
      body: () => [
        ['paint', slab([[-21, 8], [20, 8], [28, 41], [-27, 41]], 44, 4, 3), [0, 0, 0]],
        ...both((s) => [
          ...[-12, 0, 12].map((x) => ['paint', soft(3.4, 26, 3, 1.4), [x * 1.02, 23, s * 22], [0, 0, -x * 0.007]]),
          ['dark', soft(6, 8, 5, 2), [-29, 39, s * 14]],
        ]),
        ['dark', soft(60, 5, 50, 2.4), [0, 41, 0]],
        // Un regard dans l'ombre du couvercle.
        ...face(27.5, 33, 34, 0.2, 0.9),
        ['white', ring(6, 1.5, PI * 1.6), [25.4, 18, 0], [0, HALF + 0.0, 0]],
        ['dark', cyl(2, 28), [-33, 41, 0], [HALF, 0, 0]],
        ['yellow', soft(1.4, 4, 38, 0.6), [22.6, 11.5, 0], [0, 0, 0.22 - HALF * 0]],
      ],
      extra: () => [['paint', soft(62, 9, 52, 4.4), [30, 4, 0]], ['dark', soft(18, 2.6, 26, 1.2), [30, 9, 0]]],
      extras: [[-30, 42, 0]],
      // Le couvercle claque quand la poubelle encaisse.
      live: (m, b, dt) => {
        if (b.flash > 0) m.pop = 1;
        m.pop = Math.max(0, (m.pop || 0) - dt * 2.4);
        m.extras[0].rotation.z = Math.abs(Math.sin(m.pop * PI * 2)) * 0.22 * m.pop;
      },
    },
  };

  // Armes. at : 'front' (devant), 'top' (sur le toit) ou 'ring' (tout autour).
  // Les coordonnées partent du point de fixation ; stand est fixe, arm bouge.
  const ARMS = {
    scie: {
      at: 'top', stand: (h) => both((s) => [['steel', slab([[-9, -h], [9, -h], [5, 3], [-5, 3]], 4, 1, 2), [0, 0, s * 8]]]).concat([['dark', soft(26, 4, 26, 1.8), [0, -h + 1, 0]]]),
      arm: () => [
        ['dark', cyl(5, 24), [0, 0, 0], [HALF, 0, 0]],
        ...both((s) => [['paint', slab([[-7, -5], [52, -3], [58, 0], [52, 4], [-5, 7]], 4, 1.2, 2), [0, 0, s * 6]]]),
        ['yellow', cyl(8.5, 9), [12, 1, 0], [HALF, 0, 0]], ['steel', cyl(4.4, 18), [52, 0, 0], [HALF, 0, 0]],
        ['white', slab([[28, 6], [33, 22], [48, 29], [66, 24], [63, 20], [48, 24], [37, 19], [33, 5]], 8, 1.2, 2), [0, 0, 0]],
      ],
      tool: [[52, 0, 0], () => [['blade', sawBlade(24, 20, 2.6), [0, 0, 0]], ['red', cyl(9, 5), [0, 0, 0], [HALF, 0, 0]], ['steel', cyl(4, 7), [0, 0, 0], [HALF, 0, 0]]]],
      move: (m, b, k, dt) => {
        m.low = (m.low || 0) + ((b.spin > 0.2 ? 1 : 0) - (m.low || 0)) * Math.min(1, dt * 9);
        m.arm.rotation.z = 0.35 - (0.35 + Math.asin(Math.min(0.75, (m.high - 27) / 52))) * m.low;
        m.tool.rotation.z = -m.spun;
      },
    },
    marteau: {
      at: 'top', stand: (h) => both((s) => [['steel', slab([[-10, -h], [10, -h], [5, 4], [-5, 4]], 5, 1.2, 2), [0, 0, s * 10]]]).concat([['dark', soft(26, 4, 30, 1.8), [0, -h + 1, 0]]]),
      arm: () => [
        ['dark', cyl(6, 28), [0, 0, 0], [HALF, 0, 0]],
        ['white', soft(66, 7, 8, 2.4), [29, 0, 0]], ['yellow', soft(9, 8.4, 9.4, 2), [24, 0, 0]],
        ['steel', soft(17, 30, 24, 4), [64, -5, 0]], ['red', soft(18.4, 6, 25.4, 2.4), [64, -1, 0]],
        ...both((s) => [['blade', new T.ConeGeometry(4.5, 11, 4), [64, -24, s * 6], [PI, PI / 4, 0]]]),
      ],
      // Le bras part de l'arrière, s'abat devant, puis remonte.
      move: (m, b, k) => { const end = -Math.asin(Math.min(0.7, (m.high - 33) / 64)); m.arm.rotation.z = 2.3 + (end - 2.3) * (k < 0 ? 0 : k < 0.28 ? (k / 0.28) ** 2 : 1 - ((k - 0.28) / 0.72) ** 1.5); },
    },
    pince: {
      at: 'top', stand: (h) => both((s) => [['dark', slab([[-10, -h], [12, -h], [6, 4], [-5, 4]], 5, 1.2, 2), [0, 0, s * 10]]]),
      // Fourches fixes au ras du sol, sous la mâchoire.
      low: () => both((s) => [['steel', slab([[-8, 3], [34, 1], [39, 4], [30, 6], [-4, 15]], 6, 1), [0, 0, s * 14]]]),
      arm: () => [
        ['steel', cyl(5, 28), [0, 0, 0], [HALF, 0, 0]],
        ['paint', slab([[-9, -5], [6, -7], [34, 3], [52, -5], [62, -22], [67, -19], [60, 7], [38, 17], [2, 10]], 15, 2.4, 3), [0, 0, 0]],
        ['blade', slab([[51, -8], [62, -34], [68, -18], [62, -3]], 9, 0.8), [0, 0, 0]],
        ...[18, 31, 43].map((x, i) => ['blade', new T.ConeGeometry(3.4, 9, 4), [x, [-6, -3, -6][i], 0], [PI, 0, 0]]),
        ['yellow', cyl(5, 17), [38, 7, 0], [HALF, 0, 0]],
      ],
      move: (m, b, k, dt) => {
        const shut = b.hold > 0 ? 0.92 : k >= 0 && k < 0.45 ? 1 : 0;
        m.low = (m.low || 0) + (shut - (m.low || 0)) * Math.min(1, dt * (shut ? 22 : 6));
        m.arm.rotation.z = 0.8 - (0.8 + Math.min(0.42, (m.high - 40) / 60)) * m.low + (b.hold > 0 ? Math.random() * 0.03 : 0);
      },
    },
    flamme: {
      at: 'front', stand: () => [['dark', soft(12, 18, 24, 4), [-2, 18, 0]], ['yellow', soft(3, 14, 22, 1.4), [3.4, 18, 0]]],
      // Bonbonnes sur le toit.
      roof: () => both((s) => [
        ['red', cyl(7.5, 18), [-2, -3, s * 9.5], [0, 0, HALF]], ['red', ball(7.5), [7, -3, s * 9.5]], ['red', ball(7.5), [-11, -3, s * 9.5]],
        ['white', cyl(7.8, 4), [-2, -3, s * 9.5], [0, 0, HALF]], ['steel', cyl(2.4, 5), [15.5, -3, s * 9.5], [0, 0, HALF]],
      ]),
      arm: () => [
        ['steel', cyl(5.5, 22, 4), [12, 0, 0], [0, 0, -HALF]], ['dark', cyl(6, 9, 9), [25, 0, 0], [0, 0, -HALF]],
        ...[7, 11, 15].map((x) => ['yellow', cyl(6, 1.4), [x, 0, 0], [0, 0, HALF]]), ['eye', cyl(2, 1), [29.4, 0, 0], [0, 0, HALF]],
      ],
      pivot: [2, 20], move: (m, b) => { m.arm.rotation.z = b.firing ? Math.random() * 0.04 : 0; },
    },
    barre: {
      at: 'front', stand: () => both((s) => [
        ['paint', slab([[-12, 6], [14, 7], [26, 11], [26, 21], [14, 24], [-10, 24]], 6, 1.6, 2), [0, 0, s * 12]],
        ...bolts([[4, 15, s * 15.4, HALF], [18, 16, s * 15.4, HALF]]),
      ]).concat([['dark', cyl(6, 24), [20, 16, 0]]]),
      arm: () => [
        ['blade', soft(52, 7, 12, 2.4), [0, 0, 0]], ['steel', cyl(9.5, 10), [0, 0, 0]], ['red', cyl(5, 12), [0, 0, 0]],
        ...both((s) => [['yellow', soft(7, 8.4, 13.4, 1.6), [s * 15, 0, 0]], ['blade', slab([[-4, -6], [5, -6], [9, 0], [5, 6], [-4, 6]], 9, 1), [s * 26, 0, -s * 5], [0, s > 0 ? 0 : PI, 0]]]),
      ],
      pivot: [20, 16], move: (m) => { m.arm.rotation.y = m.spun; },
    },
    tambour: {
      at: 'front', stand: () => both((s) => [
        ['paint', slab([[-14, 6], [8, 5], [20, 11], [19, 21], [8, 26], [-12, 26]], 6, 1.6, 2), [0, 0, s * 26]],
        ['yellow', cyl(5, 2), [10, 15.5, s * 29.4], [HALF, 0, 0]],
      ]),
      arm: () => [
        ['steel', cyl(11, 44), [0, 0, 0], [HALF, 0, 0]], ...[-20, 0, 20].map((z) => ['red', cyl(12, 3), [0, 0, z], [HALF, 0, 0]]),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * PI / 4, z = i % 2 ? 10 : -10; return ['blade', slab([[-5, -3], [4, -3], [8, 6], [0, 4]], 12, 0.8), [Math.cos(a) * 12, Math.sin(a) * 12, z], [0, 0, a - HALF]]; }),
      ],
      pivot: [10, 15.5], move: (m) => { m.arm.rotation.z = -m.spun; },
    },
    verin: {
      at: 'front', stand: () => [
        ['dark', soft(12, 16, 44, 4), [-3, 15, 0]], ...both((s) => [['steel', cyl(3.4, 14), [6, 10, s * 14], [0, 0, 0.9]], ['yellow', cyl(5, 4), [-4, 22, s * 18], [HALF, 0, 0]]]),
      ],
      arm: () => [
        ['steel', slab([[-3, -3], [40, -18], [44, -18.6], [41, -16], [0, 3]], 46, 1), [0, 0, 0]],
        ...[-14, 0, 14].map((z) => ['paint', slab([[2, 1.6], [34, -12.6], [34, -11], [4, 3.4]], 8, 0.5), [0, 0.6, z]]),
        ...[-18, -6, 6, 18].map((z) => ['yellow', slab([[36, -17.4], [45, -19], [36, -14.6]], 6, 0.4), [0, 0, z]]),
      ],
      pivot: [-2, 20], move: (m, b, k) => { m.arm.rotation.z = k < 0 ? 0 : k < 0.18 ? (k / 0.18) * 1.15 : 1.15 * (1 - (k - 0.18) / 0.82); },
    },
    foret: {
      at: 'front', stand: () => [
        ['dark', cyl(14, 12, 14, 28), [-1, 18, 0], [0, 0, HALF]], ['yellow', cyl(14.6, 3, 14.6, 28), [2, 18, 0], [0, 0, HALF]], ['steel', cyl(9, 10), [5, 18, 0], [0, 0, HALF]],
      ],
      arm: () => [
        ['steel', cyl(6, 30), [-8, 0, 0], [0, 0, HALF]], ['blade', new T.ConeGeometry(11, 34, 24), [22, 0, 0], [0, 0, -HALF]], ['red', cyl(12, 5), [4, 0, 0], [0, 0, HALF]],
        ...Array.from({ length: 26 }, (_, i) => { const k = i / 26, a = i * 0.8, r = 11.4 * (1 - k); return ['steel', rb(4, 3, 5.4 * (1 - k * 0.6), 0.4), [6 + k * 32, Math.sin(a) * r, Math.cos(a) * r], [-a, 0, 0]]; }),
      ],
      pivot: [6, 18], move: (m, b, k, dt) => {
        m.arm.rotation.x += dt * (k >= 0 ? 55 : 5);
        m.arm.position.x = m.rest + (k < 0 ? 0 : k < 0.24 ? (k / 0.24) * 22 : 22 * (1 - (k - 0.24) / 0.76));
      },
    },
    coque: {
      at: 'ring', stand: () => [0, 1, 2, 3].map((i) => ['dark', soft(20, 4, 6, 1.6), [Math.cos(i * HALF + PI / 4) * 36, 0, Math.sin(i * HALF + PI / 4) * 36], [0, -(i * HALF + PI / 4), 0]]),
      arm: () => [
        ['steel', spin([[45, -4], [49, -4], [50, 0], [49, 4], [45, 4], [45, -4]], 44), [0, 0, 0]],
        ...Array.from({ length: 8 }, (_, i) => { const a = i * PI / 4; return ['paint', soft(3, 9.4, 13, 1.2), [Math.cos(a + 0.39) * 48.6, 0, -Math.sin(a + 0.39) * 48.6], [0, a + 0.39, 0]]; }),
        ...Array.from({ length: 4 }, (_, i) => { const a = i * HALF; return ['blade', slab([[-7, -6], [5, -6], [11, 0], [5, 6], [-7, 6]], 11, 1), [Math.cos(a) * 50, 0, -Math.sin(a) * 50], [0, a, 0]]; }),
      ],
      pivot: [0, 0], move: (m) => { m.arm.rotation.y = m.spun; },
    },
  };

  // --- Pièces d'atelier ---------------------------------------------------------

  const FRONT = {
    pelle: () => [
      // Godet courbe : lame au ras du sol, dos relevé.
      ['steel', slab([[32, 15], [36, 6], [46, 1.6], [70, 0.4], [70, 1.8], [48, 4], [40, 8], [36, 16]], 66, 0.5), [0, 0, 0]],
      ...both((s) => [
        ['yellow', slab([[33, 15], [37, 5], [48, 1], [64, 1], [50, 9], [40, 16]], 3, 0.6), [0, 0, s * 33]],
        ['dark', rb(26, 5, 5, 1), [24, 10, s * 19]],
      ]),
      ...[-26, -13, 0, 13, 26].map((z) => ['blade', slab([[66, 0.2], [77, 0.2], [66, 2.6]], 7, 0.3), [0, 0, z]]),
    ],
    fourches: () => [
      ['dark', rb(7, 9, 56, 1.5), [31, 9, 0]],
      ...[-21, 0, 21].flatMap((z) => [['blade', slab([[30, 1], [82, 0.4], [82, 1.2], [44, 6], [30, 11]], 7, 0.7), [0, 0, z]], ['yellow', rb(9, 10, 8.4, 1), [33, 8, z]]]),
    ],
    pointes: () => [
      ['dark', rb(9, 13, 62, 2), [33, 10, 0]],
      ...[-26, -13, 0, 13, 26].flatMap((z) => [['blade', new T.ConeGeometry(4.6, 22, 10), [48, 10, z], [0, 0, -HALF]], ['yellow', cyl(5.6, 3), [38, 10, z], [0, 0, HALF]]]),
    ],
  };
  const GUARD = {
    acier: () => both((s) => [
      ['steel', slab([[-36, 5], [30, 5], [36, 11], [28, 24], [-32, 24], [-36, 19]], 4, 0.9), [0, 0, s * 39]],
      ['yellow', slab([[-20, 5.6], [-10, 5.6], [-2, 23.4], [-12, 23.4]], 1, 0.2), [0, 0, s * 41.3]],
      ...bolts([[-30, 9, s * 41.4, HALF], [-30, 20, s * 41.4, HALF], [24, 9, s * 41.4, HALF], [22, 20, s * 41.4, HALF]]),
    ]).concat([['steel', rb(4, 18, 62, 1), [-41, 14, 0]]]),
    jupe: () => both((s) => [['dark', slab([[-40, 1], [34, 1], [28, 11], [-36, 11]], 7, 1), [0, 0, s * 39], [s * 0.3, 0, 0]], ['steel', rb(66, 2.4, 3, 0.5), [-3, 11, s * 37]]])
      .concat([['dark', rb(7, 11, 74, 1.4), [-42, 6, 0], [0, 0, -0.3]]]),
    arceau: () => both((s) => [
      ['yellow', new T.TorusGeometry(31, 2.4, 8, 22, PI), [-6, 21, s * 21], [0, 0, 0], [1.05, 1.12, 1]],
    ]).concat([-28, 0, 20].map((x) => ['yellow', cyl(2, 42), [x, 21 + Math.sqrt(Math.max(0, 1 - ((x + 6) / 32.5) ** 2)) * 34.5, 0], [HALF, 0, 0]])),
  };
  const TOOL = {
    turbo: () => both((s) => [['steel', cyl(6, 20, 4.6), [-4, 5, s * 8], [0, 0, HALF]], ['red', cyl(6.4, 3), [-6, 5, s * 8], [0, 0, HALF]], ['dark', cyl(4.8, 1), [-14.6, 5, s * 8], [0, 0, HALF]]]),
    grappin: () => [['dark', cyl(7, 20), [0, 6, 0], [HALF, 0, 0]], ['rust', cyl(8, 13), [0, 6, 0], [HALF, 0, 0]], ['steel', cyl(1.6, 22), [14, 9, 0], [0, 0, HALF]], ...[0, 1, 2].map((i) => ['blade', rb(9, 2, 2, 0.4), [25 - 3, 9 + Math.sin(i * 2.1) * 3.5, Math.cos(i * 2.1) * 3.5], [i * 2.1, 0, 0.6]])],
    saut: () => both((s) => Array.from({ length: 4 }, (_, i) => ['blade', new T.TorusGeometry(5.6, 1.1, 6, 14), [0, 2 + i * 3.4, s * 9], [HALF, 0, 0]]).concat([['red', cyl(7, 3), [0, 16, s * 9]]])),
    bouclier: () => [['dark', cyl(9, 5), [0, 2, 0]], ['steel', cyl(3, 14), [0, 9, 0]], ...[7, 11, 15].map((y, i) => ['led', new T.TorusGeometry(6.4 - i * 1.4, 1, 6, 18), [0, y, 0], [HALF, 0, 0]])],
    soin: () => [['white', rb(17, 13, 22, 2), [0, 7, 0]], ['red', rb(4, 1.4, 15, 0.3), [0, 14, 0]], ['red', rb(13, 1.4, 4.6, 0.3), [0, 14, 0]], ['red', rb(1.4, 9, 3.4, 0.3), [-8.8, 7, 0]], ['red', rb(1.4, 3.4, 11, 0.3), [-8.8, 7, 0]]],
    mine: () => [['dark', rb(12, 5, 28, 1), [0, 2, 0]], ...[-9, 0, 9].flatMap((z) => [['steel', cyl(6.5, 4), [-2, 8, z], [0, 0, 0.7]], ['red', cyl(2.2, 6), [-2, 8, z], [0, 0, 0.7]]])],
  };
  const mineParts = () => [['dark', cyl(12, 4, 10), [0, 2, 0]], ['yellow', cyl(8, 3), [0, 4, 0]], ...[0, 1, 2, 3, 4, 5].map((i) => ['steel', cyl(1.3, 5), [Math.cos(i * PI / 3) * 10, 4, Math.sin(i * PI / 3) * 10]])];

  // Chenilles : la bande défile grâce à deux rangées de patins décalées en boucle.
  function tracks(inner) {
    const STEP = 9, rows = [];
    inner.add(piece('tracks', () => both((s) => [
      ['tyre', slab([[-34, 2], [28, 2], [37, 9], [37, 15], [30, 22], [-33, 22], [-40, 15], [-40, 9]], 13, 1), [0, 0, s * 32]],
      ...[-28, -10, 8, 25].map((x) => ['steel', cyl(7, 15), [x, 11, s * 32], [HALF, 0, 0]]),
      ...[-28, -10, 8, 25].map((x) => ['dark', cyl(2.6, 16), [x, 11, s * 32], [HALF, 0, 0]]),
    ])));
    for (const s of [-1, 1]) for (const top of [0, 1]) {
      const g = piece('cleats', () => Array.from({ length: 7 }, (_, i) => ['dark', rb(4, 2.4, 14.5, 0.5), [-31 + i * STEP, 0, 0]]));
      g.position.set(0, top ? 22.6 : 1.4, s * 32);
      inner.add(g);
      rows.push({ g, s, top });
    }
    let run = [0, 0];
    return (v, av, dt) => rows.forEach(({ g, s, top }, i) => {
      if (!(i % 2)) run[s > 0 ? 1 : 0] += (v - s * av * 30) * dt;
      const r = run[s > 0 ? 1 : 0];
      g.position.x = ((((top ? r : -r) % STEP) + STEP) % STEP);
    });
  }

  // Huit pattes articulées, levées quatre par quatre comme une araignée.
  function legs(inner) {
    const all = [];
    const leg = () => [
      ['steel', new T.SphereGeometry(5.4, 12, 8), [0, 0, 0]],
      ['paint', slab([[-3.4, 0], [3.4, 0], [2.6, 27], [-2.6, 27]], 5, 0.8), [0, 0, 0], [0.95, 0, 0]],
      ['dark', new T.SphereGeometry(4.6, 12, 8), [0, 16, 22]],
      ['steel', cyl(1.3, 20), [0, 10.5, 11], [0.95, 0, 0]],
      ['dark', slab([[-3, 0], [3, 0], [1, -43], [-1, -43]], 4.4, 0.7), [0, 16, 22], [-0.33, 0, 0]],
      ['blade', new T.ConeGeometry(2.4, 9, 8), [0, -27, 36.5], [PI - 0.33, 0, 0]],
    ];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const splay = [-0.75, -0.26, 0.26, 0.75][i], hip = new T.Group();
      hip.position.set(-24 + i * 15, 21, s * 21);
      hip.userData = { base: (s > 0 ? 0 : PI) + s * -splay * -1, s, odd: (i + (s > 0 ? 1 : 0)) % 2 };
      hip.add(piece('leg', leg, inner.userData));
      inner.add(hip);
      all.push(hip);
    }
    let phase = 0;
    return (v, av, dt, b) => {
      const speed = Math.min(1, (Math.hypot(b.vx, b.vy) + Math.abs(av) * 25) / 130);
      phase += dt * (3 + speed * 15);
      for (const h of all) {
        const { base, s, odd } = h.userData, p = phase + odd * PI, air = b.z > 4 ? 1 : 0;
        h.rotation.set(0, base + s * Math.sin(p) * 0.34 * speed, 0);
        h.children[0].rotation.x = air ? 0.4 + Math.sin(p) * 0.2 : -Math.max(0, Math.cos(p)) * 0.42 * speed;
      }
    };
  }

  const PIVOT = 15; // hauteur du centre du robot, autour duquel il se retourne

  // build : montage d'atelier (voir Sim.PARTS).
  function robot(build, color) {
    // Sans arme : robot nu, pour les vignettes du menu.
    const d = BASE[build.base], g0 = ARMS[build.weapon] || { at: 'top', stand: () => [], arm: () => [], move() {} };
    const own = {
      paint: new T.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 }),
      eye: new T.MeshBasicMaterial({ color: '#8ff4ff', toneMapped: false }),
    };
    const all = new T.Group(), body = new T.Group(), inner = new T.Group();
    body.position.y = PIVOT;
    inner.position.y = -PIVOT;
    all.add(body);
    body.add(inner);
    inner.add(piece(build.base + '-body', d.body, own));
    const m = { all, body, spun: 0, roll: 0, up: 0, extras: [] };
    for (const at of d.extras || []) {
      const g = piece(build.base + '-extra', d.extra, own);
      g.position.set(...at);
      inner.add(g);
      m.extras.push(g);
    }
    const wheels = [];
    let walk = null, rise = 0;
    inner.userData = own;
    if (build.move === 'chenilles') walk = tracks(inner);
    else if (build.move === 'pattes') { walk = legs(inner); rise = 9; } else for (const [r, w, spots] of [d.wheels, d.small || [1, 1, []]]) for (const [x, z] of spots) {
      const g = piece(`wheel-${r}-${w}`, wheel(r, w));
      g.position.set(x, r, z);
      inner.add(g);
      wheels.push({ g, r, z });
    }
    inner.position.y += rise;
    if (FRONT[build.front]) {
      m.front = new T.Group();
      m.front.add(piece('front-' + build.front, FRONT[build.front]));
      m.front.position.set(d.front - 34, -rise, 0); // la lame reste au ras du sol
      inner.add(m.front);
    }
    if (GUARD[build.guard]) {
      const g = piece('guard-' + build.guard, GUARD[build.guard]);
      if (build.guard === 'arceau') g.scale.y = Math.max(0.95, (d.deck + 24) / 56);
      if (build.guard === 'acier') g.scale.y = 0.85;
      if (build.move === 'pattes' && build.guard !== 'arceau') g.scale.z = 0.72;
      inner.add(g);
    }
    // Briques réactives : elles disparaissent une à une.
    const bricks = build.guard !== 'reactif' ? [] : [-24, -6, 12].map((x) => {
      const g = piece('bricks', () => both((s) => [['yellow', rb(14, 13, 6, 1), [0, 15, s * 38]], ['dark', rb(8, 7, 7, 0.6), [0, 15, s * 38]]]));
      g.position.x = x;
      if (build.move === 'pattes') g.scale.z = 0.72;
      inner.add(g);
      return g;
    });
    const kit = TOOL[build.tool] ? piece('tool-' + build.tool, TOOL[build.tool]) : new T.Group();
    kit.position.set(d.kit[0], d.kit[1] - 1, 0);
    kit.scale.setScalar(0.8);
    inner.add(kit);
    // Fixation de l'arme.
    const spot = g0.at === 'top' ? [d.top[0], d.top[1], 0] : g0.at === 'front' ? [d.front - 2, 0, 0] : [0, build.move === 'chenilles' ? 28 : 21, 0];
    const mount = new T.Group(), [px, py] = g0.pivot || [0, 0];
    mount.position.set(...spot);
    inner.add(mount);
    const drop = d.top[1] - d.deck;
    mount.add(piece(`${build.weapon}-stand-${g0.at === 'top' ? drop : 0}`, () => g0.stand(drop), own));
    if (g0.low) {
      const g = piece(build.weapon + '-low', g0.low, own);
      g.position.set(d.front, -rise, 0);
      inner.add(g);
    }
    if (g0.roof) {
      const g = piece(build.weapon + '-roof', g0.roof, own);
      g.position.set(d.top[0], d.deck + 10, 0);
      inner.add(g);
    }
    m.arm = piece(build.weapon + '-arm', g0.arm, own);
    m.arm.position.set(px, py, 0);
    m.rest = px;
    m.high = d.top[1] + rise;
    mount.add(m.arm);
    if (g0.tool) {
      m.tool = piece(build.weapon + '-tool', g0.tool[1], own);
      m.tool.position.set(...g0.tool[0]);
      m.arm.add(m.tool);
    }
    m.animate = (b, dt) => {
      m.spun = (m.spun + b.spin * dt * 46) % (PI * 2);
      const v = b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a);
      if (walk) walk(v, b.av, dt, b);
      if (m.front) { m.up += ((b.frontCd > 0.9 ? 1 : 0) - m.up) * Math.min(1, dt * 16); m.front.rotation.z = m.up * (build.front === 'pointes' ? 0 : 0.3); }
      bricks.forEach((g, i) => { g.visible = i < b.bricks; });
      for (const { g, r, z } of wheels) g.rotation.z -= ((v + (z > 0 ? -1 : 1) * b.av * 28) * dt) / r;
      if (d.live) d.live(m, b, dt);
      g0.move(m, b, b.act < 0 ? -1 : b.act / 0.5, dt);
      own.paint.emissive.set(b.flash > 0 ? '#8a7f78' : '#000');
      // Les yeux rougissent quand la machine souffre, et s'éteignent au K.-O.
      own.eye.color.set(b.hp <= 0 ? '#1c1a20' : b.hp < b.maxHp * 0.3 ? '#ff5a3c' : '#8ff4ff');
      // Retournement : une demi-vrille en l'air, l'autre au redressement.
      if (b.toss) m.roll = Math.min(PI, m.roll + dt * 8);
      else if (b.flipped > 0.28) m.roll = PI;
      else if (m.roll > 0) { m.roll += dt * 12; if (m.roll >= PI * 2) m.roll = 0; }
      const hop = m.roll > PI ? Math.sin(m.roll - PI) * 26 : 0;
      body.rotation.x = m.roll;
      // Porté par des fourches, le robot pique du nez en arrière.
      const tilt = b.perch > 0 ? 0.3 : b.z > 0 ? (b.jump ? 0.12 : 0.25) * Math.min(1, b.z / 30) : 0;
      body.rotation.z += (tilt - body.rotation.z) * Math.min(1, dt * 14);
      body.position.y = PIVOT + hop + (m.roll === PI ? 14 : 0) + Math.abs(body.rotation.z) * 26;
    };
    m.dispose = () => { own.paint.dispose(); own.eye.dispose(); };
    return m;
  }

  root.Models = { robot, mineParts, weld, piece, rb, slab, cyl, sawBlade, std, MATS };
})(globalThis);
