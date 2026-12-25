// Robots, armes et caisses en 3D, assemblés à partir de formes simples.
// Repère d'un modèle : l'avant est vers +x, le haut vers +y, la droite vers +z.
(function (root) {
  'use strict';
  const T = root.THREE;
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
  const MATS = {
    dark: std('#35323a', { roughness: 0.75 }),
    steel: std('#a9a6ad', { roughness: 0.35, metalness: 0.55 }),
    white: std('#fffdf5', { roughness: 0.25 }),
    ink: std('#17141a', { roughness: 0.2 }),
    red: std('#e4402b'),
    yellow: std('#f2c230'),
    blue: std('#4fb4e6', { emissive: '#1b5f86' }),
    olive: std('#5f7350'),
    glow: new T.MeshBasicMaterial({ color: '#7de3f4' }),
  };

  // Boîte aux arêtes arrondies.
  function rb(w, h, d, r = 3) {
    const x = w / 2 - r, y = h / 2 - r, s = new T.Shape();
    s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 2 });
    return g.translate(0, 0, -(d / 2 - r));
  }
  const ball = (r) => new T.SphereGeometry(r, 18, 12);
  const cyl = (r, h, r2 = r) => new T.CylinderGeometry(r2, r, h, 16);
  const HALF = Math.PI / 2;

  // Regroupe les pièces par matériau : une dizaine d'appels de dessin par robot au lieu de quarante.
  function weld(parts) {
    const by = new Map();
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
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

  const both = (f) => [...f(-1), ...f(1)];
  const wheel = (r, h, x, y, z, mat = 'steel') => [mat, cyl(r, h), [x, y, z], [HALF, 0, 0]];

  function eyes(x, y, z, r, angry) {
    return both((s) => [
      ['white', ball(r), [x, y, s * z]],
      ['ink', ball(r * 0.52), [x + r * 0.66, y - r * 0.05, s * (z - r * 0.12)]],
      ['white', ball(r * 0.16), [x + r * 1.12, y + r * 0.22, s * (z - r * 0.12) - r * 0.12]],
      ['trim', new T.SphereGeometry(r * 1.13, 16, 6, 0, Math.PI * 2, 0, HALF * 0.8), [x, y, s * z], [-s * angry, 0, -0.3]],
    ]);
  }

  const claw = (x, y, z) => [
    ['steel', ball(5), [x, y, z]],
    ['steel', rb(13, 4, 5, 1.5), [x + 8, y + 5, z], [0, 0, -0.35]],
    ['steel', rb(13, 4, 5, 1.5), [x + 8, y - 5, z], [0, 0, 0.35]],
  ];

  const BUILD = {
    boulon: {
      head: 84, gun: [8, 43, 27],
      base: () => [
        ...both((s) => [
          ['dark', rb(54, 19, 13, 5), [0, 10, s * 19]],
          ...[-17, 0, 17].map((x) => wheel(6, 15, x, 9.5, s * 19.5)),
          ['trim', rb(46, 4, 15, 1.5), [0, 21, s * 19]],
        ]),
        ['paint', rb(42, 13, 28, 4), [0, 19, 0]],
        ['yellow', rb(4, 6, 20, 1.5), [22, 19, 0]],
      ],
      top: () => [
        ['steel', cyl(9, 8), [0, 28, 0]],
        ['paint', rb(30, 28, 38, 7), [0, 44, 0]],
        ['white', rb(4, 13, 22, 1.8), [14.5, 48, 0]],
        ['red', wheel(3.4, 3, 0, 0, 0)[1], [17, 48, -5], [0, 0, HALF]],
        ['yellow', cyl(3.4, 3), [17, 48, 5], [0, 0, HALF]],
        ...[-6, 0, 6].map((z) => ['dark', rb(4, 6, 3, 1), [14.5, 36, z]]),
        ['dark', rb(9, 20, 24, 3), [-18, 46, 0]],
        ...both((s) => [
          ['steel', ball(8), [0, 52, s * 22]],
          ['dark', cyl(4.5, 18), [3, 45, s * 25], [0, 0, 0.6]],
        ]),
        ...claw(14, 40, -26),
        ['steel', cyl(9, 5), [0, 59, 0]],
        ['paint', new T.SphereGeometry(14, 20, 10, 0, Math.PI * 2, 0, HALF), [0, 64, 0], [0, 0, 0], [1, 1.15, 1.1]],
        ['trim', cyl(15, 4), [0, 62.5, 0]],
        ...eyes(10, 69, 6.6, 5.6, 0.18),
        ['steel', cyl(1.1, 12), [-4, 83, 0]],
        ['red', ball(3.4), [-4, 90, 0]],
      ],
    },
    enclume: {
      head: 92, gun: [10, 48, 36],
      base: () => [
        ...both((s) => [
          ['dark', rb(68, 26, 18, 7), [0, 13, s * 24]],
          ...[-21, 0, 21].map((x) => wheel(8.5, 20, x, 13, s * 24.5)),
          ['trim', rb(58, 5, 20, 2), [0, 28, s * 24]],
        ]),
        ['paint', rb(54, 18, 34, 4), [0, 24, 0]],
        ['steel', rb(6, 22, 66, 2), [38, 13, 0], [0, 0, -0.25]],
        ...[-22, 0, 22].map((z) => ['yellow', rb(3, 15, 9, 1), [41, 14, z], [0, 0, -0.25]]),
      ],
      top: () => [
        ['steel', cyl(14, 8), [0, 36, 0]],
        ['paint', rb(42, 34, 50, 7), [0, 56, 0]],
        ['trim', rb(6, 20, 34, 2), [20, 58, 0]],
        ...[-10, -3.4, 3.4, 10].map((z) => ['dark', rb(4, 14, 3.4, 1), [23, 58, z]]),
        ...both((s) => [
          ['paint', rb(30, 20, 18, 6), [0, 66, s * 34]],
          ['yellow', rb(31, 4, 19, 1.5), [0, 60, s * 34]],
          ['dark', cyl(6.5, 20), [6, 53, s * 35], [0, 0, 0.7]],
          ['steel', cyl(4, 24), [-21, 76, s * 13]],
          ['dark', cyl(4.6, 4), [-21, 89, s * 13]],
        ]),
        ['steel', rb(18, 18, 17, 4), [21, 46, -35]],
        ['paint', rb(24, 17, 26, 5), [7, 80, 0]],
        ['ink', rb(4, 9, 22, 1.6), [18.5, 80, 0]],
        ...eyes(18, 80.5, 5.6, 4.6, 0.5),
        ['steel', rb(5, 7, 16, 1.5), [18, 73, 0]],
        // Bec d'enclume sur le crâne.
        ['steel', rb(16, 5, 18, 2), [5, 90, 0]],
        ['steel', new T.ConeGeometry(4.5, 14, 14), [19, 90.5, 0], [0, 0, -HALF]],
      ],
    },
    frelon: {
      head: 80, gun: [6, 40, 19],
      base: () => [
        ...both((s) => [-1, 1].flatMap((f) => [
          ['steel', cyl(2.4, 25), [f * 10, 17, s * 11], [s * 0.62, 0, -f * 0.6]],
          wheel(8, 7, f * 17, 8, s * 18, 'dark'),
          wheel(4, 8, f * 17, 8, s * 18, 'yellow'),
        ])),
        ['dark', rb(24, 9, 16, 3), [0, 26, 0]],
      ],
      top: () => [
        ['paint', rb(18, 20, 22, 6), [2, 42, 0]],
        ['yellow', rb(4, 9, 13, 1.6), [10, 43, 0]],
        ['paint', ball(12), [-17, 41, 0], [0, 0, 0.35], [1.5, 1, 1]],
        ...[[-13, 12.2], [-20, 11.7], [-27, 8.8]].map(([x, r]) => ['ink', new T.TorusGeometry(r, 1.7, 8, 20), [x, 41 + (x + 17) * 0.36, 0], [0, HALF, 0.35]]),
        ['steel', new T.ConeGeometry(3, 13, 12), [-38, 33.5, 0], [0, 0, HALF + 0.35]],
        ...both((s) => [
          ['steel', ball(4.6), [2, 48, s * 13]],
          ['dark', cyl(2.8, 13), [4, 43, s * 16], [0, 0, 0.7]],
          ['dark', cyl(0.9, 17), [6, 77, s * 6], [s * 0.45, 0, -0.45]],
          ['yellow', ball(2.7), [10, 84, s * 10]],
        ]),
        ...claw(10, 38, -17),
        ['dark', cyl(5, 6), [2, 54, 0]],
        ['paint', ball(12), [2, 64, 0], [0, 0, 0], [1, 0.92, 1.15]],
        ...eyes(9, 65.5, 7, 6.4, 0.3),
      ],
      wings: true,
    },
  };

  const pipe = (mat, r, len, x, y = 0, z = 0) => [mat, cyl(r, len), [x, y, z], [0, 0, HALF]];
  const GUNS = {
    canon: () => [['dark', rb(16, 12, 12, 3), [0, 0, 0]], pipe('steel', 4, 22, 17), pipe('dark', 5.4, 6, 28)],
    mitraille: () => [['dark', rb(20, 14, 14, 3), [0, 0, 0]], ...[0, 1, 2, 3].map((i) => pipe('steel', 1.9, 28, 21, Math.sin(i * HALF) * 3.6, Math.cos(i * HALF) * 3.6)), pipe('dark', 6, 3, 28), ['yellow', cyl(7, 8), [-2, -9, 0], [HALF, 0, 0]]],
    pompe: () => [['dark', rb(20, 14, 16, 3), [0, 0, 0]], pipe('steel', 4.6, 20, 18, 0, -4.8), pipe('steel', 4.6, 20, 18, 0, 4.8), ['yellow', rb(8, 13, 22, 2), [18, 0, 0]]],
    rail: () => [['dark', rb(22, 13, 13, 3), [0, 0, 0]], ['steel', rb(44, 4, 7, 1.2), [28, 5.5, 0]], ['steel', rb(44, 4, 7, 1.2), [28, -5.5, 0]], pipe('glow', 2.4, 40, 28)],
    roquette: () => [['olive', rb(32, 21, 21, 4), [5, 3, 0]], ['yellow', rb(4, 22, 22, 1.6), [12, 3, 0]], ...[-1, 1].flatMap((a) => [-1, 1].map((b) => ['red', new T.ConeGeometry(3.7, 9, 12), [23, 3 + a * 4.6, b * 4.6], [0, 0, -HALF]]))],
  };

  const cache = new Map();
  function meshes(key, build, own = {}) {
    if (!cache.has(key)) cache.set(key, weld(build()));
    const g = new T.Group();
    for (const [mat, geo] of cache.get(key)) {
      const m = new T.Mesh(geo, own[mat] || MATS[mat]);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }

  const gun = (kind) => meshes('gun-' + kind, GUNS[kind]);
  const wingGeo = new T.SphereGeometry(1, 14, 8);
  const wingMat = new T.MeshStandardMaterial({ color: '#dff3f7', transparent: true, opacity: 0.55, roughness: 0.1 });

  function robot(type, color) {
    const b = BUILD[type];
    const paint = std(color, { roughness: 0.38 });
    const trim = std(new T.Color(color).multiplyScalar(0.55), { roughness: 0.5 });
    const own = { paint, trim };
    const all = new T.Group(), base = meshes(type + '-base', b.base, own), top = meshes(type + '-top', b.top, own);
    const hand = new T.Group();
    hand.position.set(...b.gun);
    top.add(hand);
    all.add(base, top);
    const wings = [];
    if (b.wings) for (const s of [-1, 1]) {
      const pivot = new T.Group(), w = new T.Mesh(wingGeo, wingMat);
      pivot.position.set(-6, 54, s * 5);
      w.scale.set(8, 0.8, 19);
      w.position.set(-7, 0, s * 18);
      w.rotation.y = s * 0.45;
      pivot.add(w);
      top.add(pivot);
      wings.push(pivot);
    }
    let held = null;
    return {
      all, base, top, wings, paint, head: b.head, gunAt: b.gun,
      hold(kind) {
        if (kind === held) return;
        held = kind;
        hand.clear();
        hand.add(gun(kind));
      },
      recoil(k) { hand.position.x = b.gun[0] - 7 * k; },
      dispose() { paint.dispose(); trim.dispose(); },
    };
  }

  const PICKUPS = {
    soin: () => [['white', rb(30, 26, 30, 5), [0, 0, 0]], ['red', rb(32, 6, 16, 1), [0, 0, 0]], ['red', rb(32, 16, 6, 1), [0, 0, 0]], ['red', rb(16, 6, 32, 1), [0, 0, 0]], ['red', rb(6, 16, 32, 1), [0, 0, 0]]],
    bouclier: () => {
      const s = new T.Shape();
      s.moveTo(0, 20);
      s.quadraticCurveTo(9, 14, 17, 14); s.quadraticCurveTo(18, -9, 0, -20);
      s.quadraticCurveTo(-18, -9, -17, 14); s.quadraticCurveTo(-9, 14, 0, 20);
      const g = new T.ExtrudeGeometry(s, { depth: 6, bevelSize: 2, bevelThickness: 2, bevelSegments: 2 }).translate(0, 0, -3);
      return [['steel', g, [0, 0, 0]], ['blue', g, [0, 0, 0], [0, 0, 0], [0.78, 0.78, 1.25]]];
    },
  };

  function pickup(kind) {
    if (PICKUPS[kind]) return meshes('pick-' + kind, PICKUPS[kind]);
    const g = new T.Group(), model = gun(kind);
    model.scale.setScalar(1.25);
    model.position.set(-12, 9, 0);
    g.add(meshes('pick-crate', () => [['yellow', rb(38, 8, 24, 2), [0, -12, 0]], ['dark', rb(40, 3, 26, 1), [0, -12, 0]]]), model);
    return g;
  }

  root.Models = { robot, pickup, weld, rb, std, MATS };
})(globalThis);
