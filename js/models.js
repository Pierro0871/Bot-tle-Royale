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
  };

  const PIVOT = 15; // hauteur du centre du robot, autour duquel il se retourne

  function robot(type, color) {
    const d = BUILD[type];
    const own = { paint: std(color, { roughness: 0.34, metalness: 0.35 }) };
    const all = new T.Group(), body = new T.Group(), inner = new T.Group();
    body.position.y = PIVOT;
    inner.position.y = -PIVOT;
    all.add(body);
    body.add(inner);
    inner.add(piece(type + '-body', d.body, own));
    const [r, w, spots] = d.wheels;
    const wheels = spots.map(([x, z]) => {
      const g = piece(`wheel-${r}-${w}`, wheel(r, w));
      g.position.set(x, r, z);
      inner.add(g);
      return g;
    });
    const m = { all, body, wheels, spun: 0, r, roll: 0 };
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
      wheels.forEach((g, i) => { g.rotation.z -= ((v + (spots[i][1] > 0 ? -1 : 1) * b.av * 28) * dt) / r; });
      d.move(m, b, b.act < 0 ? -1 : b.act / 0.5, dt);
      own.paint.emissive.set(b.flash > 0 ? '#8a7f78' : '#000');
      // Retournement : une demi-vrille en l'air, l'autre au redressement.
      if (b.toss) m.roll = Math.min(PI, m.roll + dt * 8);
      else if (b.flipped > 0.28) m.roll = PI;
      else if (m.roll > 0) { m.roll += dt * 12; if (m.roll >= PI * 2) m.roll = 0; }
      const hop = m.roll > PI ? Math.sin(m.roll - PI) * 26 : 0;
      body.rotation.x = m.roll;
      body.rotation.z = b.z > 0 ? 0.25 * Math.min(1, b.z / 30) : 0;
      body.position.y = PIVOT + hop + (m.roll === PI ? 14 : 0);
    };
    m.dispose = () => own.paint.dispose();
    return m;
  }

  root.Models = { robot, weld, piece, rb, slab, cyl, sawBlade, std, MATS };
})(globalThis);
