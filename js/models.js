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
    blade: std('#dcdce0', { roughness: 0.18, metalness: 0.95 }),
    rust: std('#6a5a50', { roughness: 0.7, metalness: 0.6 }),
    yellow: std('#f2c230'),
    white: std('#eeeae2'),
    red: std('#e4402b'),
    led: new T.MeshBasicMaterial({ color: '#9dffcf' }),
  };

  // Profil 2D (points x, y) extrudé en largeur, centré sur z = 0.
  function slab(points, depth, bevel = 1.5) {
    const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    return new T.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 }).translate(0, 0, -(depth / 2 - bevel));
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

  // wheels : [rayon, largeur, positions]. move(m, b, k) anime l'arme ;
  // m.spun est l'angle cumulé de rotation, k l'avancement du geste (0 à 1).
  const BUILD = {
    cyclone: {
      wheels: [14, 11, [[-19, 28], [-19, -28]]],
      body: () => [
        ['paint', slab([[-34, 5], [18, 5], [24, 11], [10, 24], [-26, 26], [-34, 20]], 40, 2), [0, 0, 0]],
        ['dark', rb(56, 5, 48, 1.5), [-4, 6, 0]],
        ['white', rb(20, 1.6, 41, 0.6), [-10, 25.4, 0], [0, 0, -0.05]],
        ['dark', rb(13, 3, 20, 1), [-12, 26.6, 0]],
        ...both((s) => [
          ['steel', slab([[2, 2], [40, 7], [48, 11], [48, 25], [40, 27], [6, 23]], 5, 1), [0, 0, s * 13]],
          ['dark', rb(13, 5, 20, 1.5), [-19, 25, s * 27]],
          ...bolts([[12, 16, s * 16.5, HALF], [28, 18, s * 16.5, HALF], [40, 23, s * 16.5, HALF]]),
        ]),
        ['steel', cyl(6.5, 26), [42, 16, 0]],
        ['led', rb(2, 2, 8, 0.4), [-34, 17, 0]],
        ...bolts([[-28, 26.5, 14], [-28, 26.5, -14], [6, 25.5, 14], [6, 25.5, -14]]),
      ],
      arm: { at: [42, 16, 0], parts: () => [
        ['blade', rb(62, 7, 13, 1.5), [0, 0, 0]],
        ['steel', cyl(10, 11), [0, 0, 0]],
        ...both((s) => [['red', rb(9, 10, 15, 1.5), [s * 26, 0, 0]], ['blade', slab([[-4, -5], [5, -5], [7, 0], [5, 5], [-4, 5]], 8, 0.8), [s * 31, 0, -s * 6], [0, s > 0 ? 0 : PI, 0]]]),
      ] },
      move: (m) => { m.arm.rotation.y = m.spun; },
    },
    scalpel: {
      wheels: [11, 9, [[-20, 29], [-20, -29], [12, 29], [12, -29]]],
      body: () => [
        ['paint', slab([[-34, 5], [38, 2], [40, 5], [6, 23], [-28, 25], [-34, 19]], 46, 2), [0, 0, 0]],
        ['white', slab([[2, 24.2], [38, 5.6], [39, 7], [3, 26]], 12, 0.5), [0, 0, 0]],
        ...both((s) => [
          ['steel', slab([[-24, 22], [-8, 22], [-14, 40], [-20, 40]], 5, 1), [0, 0, s * 9]],
          ['dark', rb(60, 9, 4, 1), [-4, 11, s * 24]],
          ...bolts([[-16, 28, s * 12, HALF], [30, 10.6, s * 18, 0, -0.5], [14, 20, s * 18, 0, -0.5]]),
        ]),
        ['dark', cyl(5, 26), [-17, 37, 0], [HALF, 0, 0]],
        ['dark', rb(16, 7, 34, 1.5), [-25, 26, 0]],
      ],
      arm: { at: [-17, 37, 0], parts: () => [
        ...both((s) => [['paint', slab([[-6, -5], [60, -14], [66, -10], [64, -5], [-4, 6]], 3.4, 0.8), [0, 0, s * 5.5]]]),
        ['steel', cyl(4.4, 17), [62, -10, 0], [HALF, 0, 0]],
        ['yellow', cyl(8, 12), [14, 0, 0], [HALF, 0, 0]],
        ['steel', slab([[36, -4], [40, 9], [62, 17], [78, 10], [76, 7], [61, 13], [44, 5]], 9, 0.8), [0, 0, 0]],
      ] },
      tool: { at: [62, -10, 0], parts: () => [['blade', sawBlade(25, 22, 2.6), [0, 0, 0]], ['steel', cyl(8, 6), [0, 0, 0], [HALF, 0, 0]]] },
      move: (m, b, k, dt) => {
        m.low = (m.low || 0) + ((b.spin > 0.2 ? 1 : 0) - (m.low || 0)) * Math.min(1, dt * 9);
        m.arm.rotation.z = 0.42 - 0.5 * m.low;
        m.tool.rotation.z = -m.spun;
      },
    },
    rouleau: {
      wheels: [13, 10, [[-20, 30], [-20, -30], [6, 30], [6, -30]]],
      body: () => [
        ['paint', slab([[-36, 6], [18, 6], [22, 12], [20, 24], [-30, 28], [-36, 22]], 48, 2.5), [0, 0, 0]],
        ...[-26, -14, -2].map((x) => ['dark', rb(7, 1.6, 34, 0.5), [x, 28.4 - (x + 30) * 0.08, 0], [0, 0, -0.08]]),
        ...both((s) => [
          ['steel', slab([[4, 4], [40, 8], [48, 16], [42, 26], [6, 26]], 6, 1.2), [0, 0, s * 25.5]],
          ['yellow', slab([[12, 9], [20, 9], [26, 22], [18, 22]], 1.4, 0.3), [0, 0, s * 29]],
          ...bolts([[8, 15, s * 29, HALF], [32, 12, s * 29, HALF], [32, 22, s * 29, HALF]]),
        ]),
        ['led', rb(2, 2, 8, 0.4), [-36, 18, 0]],
      ],
      arm: { at: [38, 16, 0], parts: () => [
        ['steel', cyl(12, 43), [0, 0, 0], [HALF, 0, 0]],
        ...both((s) => [['red', cyl(13, 4), [0, 0, s * 18], [HALF, 0, 0]]]),
        ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * PI / 3, z = (i % 3 - 1) * 12; return ['blade', slab([[-4, -3], [5, -2], [7, 5], [-2, 4]], 9, 0.6), [Math.cos(a) * 13, Math.sin(a) * 13, z], [0, 0, a - HALF]]; }),
      ] },
      move: (m) => { m.arm.rotation.z = m.spun; },
    },
    enclume: {
      wheels: [13, 12, [[-22, 32], [-22, -32], [2, 32], [2, -32], [23, 32], [23, -32]]],
      body: () => [
        ['paint', slab([[-38, 6], [34, 6], [38, 11], [28, 28], [-32, 30], [-38, 24]], 52, 2.5), [0, 0, 0]],
        ['steel', slab([[24, 2], [48, 1], [49, 4], [33, 26], [28, 27]], 60, 1), [0, 0, 0]],
        ...[-20, 0, 20].map((z) => ['yellow', slab([[27, 3], [47, 3.6], [34, 25], [30, 26]], 7, 0.3), [0.9, 0.9, z]]),
        ...both((s) => [
          ['steel', slab([[-26, 28], [0, 27], [-8, 44], [-18, 44]], 6, 1), [0, 0, s * 11]],
          ['dark', rb(68, 4, 13, 1.2), [-1, 28, s * 32]],
          ...bolts([[-13, 34, s * 14.5, HALF], [-30, 31, s * 20], [18, 30, s * 20]]),
        ]),
        ['dark', cyl(6, 34), [-13, 40, 0], [HALF, 0, 0]],
        ['rust', cyl(5, 22), [-28, 34, 14], [0, 0, HALF]],
      ],
      arm: { at: [-13, 40, 0], parts: () => [
        ['steel', slab([[-10, -4], [66, -3], [66, 3], [-10, 5]], 7, 1), [0, 0, 0]],
        ['rust', rb(15, 26, 22, 2.5), [71, -10, 0]],
        ['blade', new T.ConeGeometry(7, 13, 4), [71, -28, 0], [PI, PI / 4, 0]],
        ['red', rb(16, 5, 23, 1), [71, 1, 0]],
      ] },
      // Le bras part de l'arrière, s'abat devant, puis remonte.
      move: (m, b, k) => { m.arm.rotation.z = 2.5 - 2.58 * (k < 0 ? 0 : k < 0.28 ? (k / 0.28) ** 2 : 1 - ((k - 0.28) / 0.72) ** 1.5); },
    },
    catapulte: {
      wheels: [12, 10, [[-20, 30], [-20, -30], [8, 30], [8, -30]]],
      body: () => [
        ['dark', slab([[-36, 4], [40, 2], [40, 4], [-20, 22], [-36, 22]], 48, 1.2), [0, 0, 0]],
        ...both((s) => [
          ['paint', slab([[-37, 4], [42, 1.5], [44, 4], [-14, 27], [-37, 27]], 6, 1.4), [0, 0, s * 23]],
          ['white', slab([[-30, 9], [-16, 9], [-22, 23], [-30, 23]], 1.4, 0.3), [0, 0, s * 26.4]],
          ['rust', cyl(5, 28), [-10, 15, s * 8], [0, 0, HALF - 0.3]],
          ...bolts([[-8, 11, s * 26.4, HALF], [8, 9, s * 26.4, HALF], [24, 6.5, s * 26.4, HALF]]),
        ]),
        ['steel', cyl(4, 46), [-30, 25, 0], [HALF, 0, 0]],
      ],
      arm: { at: [-30, 25, 0], parts: () => [
        ['steel', slab([[0, -1], [76, -23], [79, -23], [74, -18], [0, 4]], 38, 0.8), [0, 0, 0]],
        ...[14, 30, 46].map((x) => ['paint', slab([[0, 0], [8, -2.3], [8, -0.7], [0, 1.6]], 34, 0.3), [x, 3.4 - x * 0.285, 0]]),
      ] },
      move: (m, b, k) => { m.arm.rotation.z = k < 0 ? 0 : k < 0.18 ? (k / 0.18) * 1.05 : 1.05 * (1 - (k - 0.18) / 0.82); },
    },
    machoire: {
      wheels: [13, 11, [[-22, 30], [-22, -30], [4, 30], [4, -30]]],
      body: () => [
        ['paint', slab([[-37, 5], [24, 5], [28, 10], [18, 27], [-30, 29], [-37, 22]], 48, 2.5), [0, 0, 0]],
        ...both((s) => [
          ['steel', slab([[16, 2], [66, 1], [70, 5], [60, 6], [24, 16]], 6, 0.8), [0, 0, s * 17]],
          ['dark', slab([[-14, 26], [16, 24], [8, 44], [-6, 44]], 6, 1), [0, 0, s * 11]],
          ...bolts([[1, 34, s * 14.5, HALF], [-30, 30, s * 18], [12, 28, s * 18]]),
        ]),
        ['steel', cyl(5, 32), [1, 39, 0], [HALF, 0, 0]],
        ['rust', cyl(6, 26), [-20, 35, 0], [0, 0, HALF - 0.35]],
      ],
      arm: { at: [1, 39, 0], parts: () => [
        ['paint', slab([[-10, -4], [6, -8], [38, 2], [58, -8], [66, -24], [70, -20], [64, 4], [40, 16], [2, 10]], 13, 1.5), [0, 0, 0]],
        ['blade', slab([[57, -10], [66, -34], [71, -18], [66, -5]], 8, 0.6), [0, 0, 0]],
        ...[20, 34, 47].map((x, i) => ['blade', new T.ConeGeometry(3.4, 9, 4), [x, [-6, -3, -7][i], 0], [PI, 0, 0]]),
        ['yellow', cyl(4, 15), [40, 7, 0], [HALF, 0, 0]],
      ] },
      move: (m, b, k, dt) => {
        const shut = b.hold > 0 ? 0.92 : k >= 0 && k < 0.45 ? 1 : 0;
        m.low = (m.low || 0) + (shut - (m.low || 0)) * Math.min(1, dt * (shut ? 22 : 6));
        m.arm.rotation.z = 0.85 - 0.8 * m.low + (b.hold > 0 ? Math.random() * 0.03 : 0);
      },
    },
    brasier: {
      wheels: [13, 10, [[-20, 30], [-20, -30], [8, 30], [8, -30]]],
      body: () => [
        ['paint', slab([[-36, 5], [30, 4], [36, 9], [14, 24], [-30, 26], [-36, 20]], 48, 2.5), [0, 0, 0]],
        ...both((s) => [
          ['yellow', cyl(8, 30), [-12, 33, s * 12], [0, 0, HALF]],
          ['steel', new T.SphereGeometry(8, 14, 8), [3, 33, s * 12]],
          ['steel', new T.SphereGeometry(8, 14, 8), [-27, 33, s * 12]],
          ['dark', cyl(8.6, 3), [-6, 33, s * 12], [0, 0, HALF]],
          ['dark', cyl(8.6, 3), [-19, 33, s * 12], [0, 0, HALF]],
          ['rust', cyl(1.8, 24), [14, 28, s * 6], [0, 0, 1.2]],
          ['white', slab([[14, 6], [30, 6], [20, 17], [10, 20]], 1.2, 0.3), [0, 0, s * 24.4]],
        ]),
      ],
      arm: { at: [18, 24, 0], parts: () => [
        ['steel', cyl(5, 30, 3.6), [12, 0, 0], [0, 0, -HALF]],
        ['dark', cyl(8, 9, 6), [28, 0, 0], [0, 0, HALF]],
        ['dark', rb(16, 14, 18, 2), [-2, -1, 0]],
        ['rust', cyl(1.4, 26), [14, -7, 0], [0, 0, HALF]],
      ] },
      move: (m, b) => { m.arm.rotation.z = b.firing ? -0.05 + Math.random() * 0.03 : -0.05; },
    },
    vrille: {
      wheels: [13, 11, [[-22, 31], [-22, -31], [4, 31], [4, -31]]],
      body: () => [
        ['paint', slab([[-37, 5], [22, 5], [28, 11], [24, 27], [-30, 30], [-37, 23]], 50, 2.5), [0, 0, 0]],
        ['dark', cyl(14, 12), [26, 17, 0], [0, 0, HALF]],
        ['steel', cyl(11, 14), [27, 17, 0], [0, 0, HALF]],
        ...both((s) => [
          ['yellow', slab([[-24, 9], [-14, 9], [-6, 26], [-16, 26]], 1.4, 0.3), [0, 0, s * 25.2]],
          ['rust', cyl(4, 40), [-6, 31, s * 13], [0, 0, HALF]],
          ...bolts([[14, 14, s * 25.6, HALF], [14, 22, s * 25.6, HALF], [2, 11, s * 25.6, HALF]]),
        ]),
      ],
      arm: { at: [30, 17, 0], parts: () => [
        ['steel', cyl(6, 34), [-12, 0, 0], [0, 0, HALF]],
        ['blade', new T.ConeGeometry(11, 38, 20), [24, 0, 0], [0, 0, -HALF]],
        ['dark', cyl(12, 6), [4, 0, 0], [0, 0, HALF]],
        ...Array.from({ length: 22 }, (_, i) => { const k = i / 22, a = i * 0.9, r = 11.5 * (1 - k); return ['steel', rb(4, 3, 5 * (1 - k * 0.6), 0.4), [6 + k * 36, Math.sin(a) * r, Math.cos(a) * r], [-a, 0, 0]]; }),
      ] },
      move: (m, b, k, dt) => {
        m.arm.rotation.x += dt * (k >= 0 ? 55 : 5);
        m.arm.position.x = 30 + (k < 0 ? 0 : k < 0.24 ? (k / 0.24) * 24 : 24 * (1 - (k - 0.24) / 0.76));
      },
    },
    toupie: {
      top: 40,
      wheels: [11, 9, [[-16, 24], [-16, -24], [16, 24], [16, -24]]],
      body: () => [
        ['dark', cyl(30, 9, 30, 28), [0, 9, 0]],
        ['steel', cyl(8, 38), [0, 22, 0]],
        ['paint', cyl(13, 5, 10), [0, 38, 0]],
      ],
      arm: { at: [0, 22, 0], parts: () => [
        ['paint', cyl(40, 13, 21, 28), [0, 5, 0]],
        ['steel', cyl(41, 5, 41, 28), [0, -3, 0]],
        ...[0, 1, 2, 3].map((i) => ['white', rb(17, 1.6, 7, 0.4), [Math.cos(i * HALF) * 30, 7.6, -Math.sin(i * HALF) * 30], [0, i * HALF, -0.6]]),
        ...[0, 1, 2].map((i) => { const a = i * PI * 2 / 3; return ['blade', slab([[-7, -5], [6, -5], [10, 0], [6, 5], [-7, 5]], 12, 1), [Math.cos(a) * 41, -2, -Math.sin(a) * 41], [0, a, 0]]; }),
      ] },
      move: (m) => { m.arm.rotation.y = m.spun; },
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
    const { type } = build, d = BUILD[type];
    const own = { paint: std(color, { roughness: 0.34, metalness: 0.35 }) };
    const all = new T.Group(), body = new T.Group(), inner = new T.Group();
    body.position.y = PIVOT;
    inner.position.y = -PIVOT;
    all.add(body);
    body.add(inner);
    inner.add(piece(type + '-body', d.body, own));
    const [r, w, spots] = d.wheels, wheels = [];
    let walk = null, rise = 0;
    inner.userData = own;
    if (build.move === 'chenilles') walk = tracks(inner);
    else if (build.move === 'pattes') { walk = legs(inner); rise = 9; } else for (const [x, z] of spots) {
      const g = piece(`wheel-${r}-${w}`, wheel(r, w));
      g.position.set(x, r, z);
      inner.add(g);
      wheels.push(g);
    }
    inner.position.y += rise;
    const m = { all, body, spun: 0, roll: 0, up: 0 };
    if (FRONT[build.front]) {
      m.front = new T.Group();
      m.front.add(piece('front-' + build.front, FRONT[build.front]));
      m.front.position.y = -rise; // la lame reste au ras du sol
      inner.add(m.front);
    }
    if (GUARD[build.guard]) {
      const g = piece('guard-' + build.guard, GUARD[build.guard]);
      if (type === 'toupie') g.scale.y = build.guard === 'arceau' ? 1.12 : 0.55; // dégage la coque
      if (build.move === 'pattes' && build.guard !== 'arceau') g.scale.z = 0.72;
      inner.add(g);
    }
    // Briques réactives : elles disparaissent une à une.
    const bricks = build.guard !== 'reactif' ? [] : [-24, -6, 12].map((x) => {
      const g = piece('bricks', () => both((s) => [['yellow', rb(14, 13, 6, 1), [0, 15, s * 38]], ['dark', rb(8, 7, 7, 0.6), [0, 15, s * 38]]]));
      g.position.x = x;
      if (type === 'toupie') g.scale.y = 0.6;
      if (build.move === 'pattes') g.scale.z = 0.72;
      inner.add(g);
      return g;
    });
    const kit = piece('tool-' + build.tool, TOOL[build.tool]);
    kit.position.set(d.top ? 0 : -29, d.top || 28, 0);
    kit.scale.setScalar(0.8);
    inner.add(kit);
    m.arm = piece(type + '-arm', d.arm.parts, own);
    m.arm.position.set(...d.arm.at);
    inner.add(m.arm);
    if (d.tool) {
      m.tool = piece(type + '-tool', d.tool.parts, own);
      m.tool.position.set(...d.tool.at);
      m.arm.add(m.tool);
    }
    m.animate = (b, dt) => {
      m.spun = (m.spun + b.spin * dt * 46) % (PI * 2);
      const v = b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a);
      if (walk) walk(v, b.av, dt, b);
      if (m.front) { m.up += ((b.frontCd > 0.9 ? 1 : 0) - m.up) * Math.min(1, dt * 16); m.front.rotation.z = m.up * (build.front === 'pointes' ? 0 : 0.3); }
      bricks.forEach((g, i) => { g.visible = i < b.bricks; });
      wheels.forEach((g, i) => { g.rotation.z -= ((v + (spots[i][1] > 0 ? -1 : 1) * b.av * 28) * dt) / r; });
      d.move(m, b, b.act < 0 ? -1 : b.act / 0.5, dt);
      own.paint.emissive.set(b.flash > 0 ? '#8a7f78' : '#000');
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
    m.dispose = () => own.paint.dispose();
    return m;
  }

  root.Models = { robot, mineParts, weld, piece, rb, slab, cyl, sawBlade, std, MATS };
})(globalThis);
