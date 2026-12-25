// Règles du jeu : aucune dépendance au navigateur, donc testable avec Node.
// Tous les réglages d'équilibrage sont dans les tableaux ci-dessous.
(function (root) {
  'use strict';

  const SIZE = 2400;
  const STEP = 1 / 60;
  const TAU = Math.PI * 2;
  const SIGHT = 640; // portée de vue des bots
  const BOT_VS_BOT = 0.35; // dégâts entre bots : fait durer la partie sans rendre le joueur plus faible

  const CHASSIS = {
    boulon: { name: 'Boulon', desc: 'Équilibré, à l’aise partout', hp: 110, speed: 255, radius: 25, mass: 1, dash: 2.6 },
    enclume: { name: 'Enclume', desc: 'Lent, blindé, percute fort', hp: 155, speed: 205, radius: 31, mass: 1.7, dash: 3.4 },
    frelon: { name: 'Frelon', desc: 'Fragile mais insaisissable', hp: 80, speed: 315, radius: 21, mass: 0.7, dash: 1.7 },
  };

  // want : distance à laquelle les bots cherchent à se battre avec cette arme.
  const WEAPONS = {
    canon: { name: 'Canon', dmg: 11, rate: 0.28, speed: 800, range: 640, spread: 0.03, n: 1, ammo: Infinity, want: 370 },
    mitraille: { name: 'Mitrailleuse', dmg: 6, rate: 0.09, speed: 900, range: 580, spread: 0.1, n: 1, ammo: 70, want: 320 },
    pompe: { name: 'Fusil à boulons', dmg: 8, rate: 0.75, speed: 850, range: 360, spread: 0.22, n: 7, ammo: 14, want: 170 },
    rail: { name: 'Railgun', dmg: 46, rate: 1.15, speed: 2400, range: 1150, spread: 0, n: 1, ammo: 7, want: 560 },
    roquette: { name: 'Roquettes', dmg: 36, rate: 0.95, speed: 540, range: 820, spread: 0.02, n: 1, ammo: 8, splash: 115, want: 400 },
  };

  const TRUCE = 4; // secondes sans tir des bots au départ

  // dmg ne s'applique qu'aux tirs des bots contre le joueur.
  const LEVELS = {
    facile: { name: 'Facile', err: 0.2, react: 0.55, dmg: 0.35 },
    normal: { name: 'Normal', err: 0.11, react: 0.32, dmg: 0.55 },
    difficile: { name: 'Difficile', err: 0.05, react: 0.16, dmg: 0.85 },
  };

  const PHASES = [
    { r: 980, wait: 20, shrink: 14, dps: 4 },
    { r: 640, wait: 16, shrink: 13, dps: 6 },
    { r: 380, wait: 14, shrink: 12, dps: 9 },
    { r: 180, wait: 12, shrink: 11, dps: 13 },
    { r: 0, wait: 10, shrink: 14, dps: 20 },
  ];

  const COLORS = ['#e8a317', '#3f7fd1', '#8b4fb8', '#3f9a5b', '#e0679a', '#e9e4da', '#4b4f58', '#2aa7a0', '#b5653a', '#9bb83a', '#6f6be0', '#c9b27a'];
  const PLAYER_COLOR = '#e4402b';
  const NAMES = ['Grille-Pain', 'Tournevis', 'Aspirator', 'Cafetron', 'Disjoncteur', 'Mixeur 3000', 'Ferraille', 'Court-Jus', 'Cliquetis', 'Rouillette', 'Mamie Vapeur', 'Perceuse', 'Boîte Noire', 'Tondeuz', 'Kevin.exe'];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  function mulberry(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Fraction [0,1] du segment où il touche le rectangle agrandi de pad, sinon Infinity.
  function segRect(x, y, dx, dy, o, pad) {
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[x, dx, o.x - pad, o.x + o.w + pad], [y, dy, o.y - pad, o.y + o.h + pad]]) {
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) return Infinity;
      } else {
        let a = (lo - p) / d, b = (hi - p) / d;
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, b);
        if (t0 > t1) return Infinity;
      }
    }
    return t0;
  }

  function segCircle(x, y, dx, dy, cx, cy, r) {
    const fx = x - cx, fy = y - cy;
    const c = fx * fx + fy * fy - r * r;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy, b = fx * dx + fy * dy;
    const disc = b * b - a * c;
    if (a === 0 || disc < 0) return Infinity;
    const t = (-b - Math.sqrt(disc)) / a;
    return t >= 0 && t <= 1 ? t : Infinity;
  }

  function sees(w, a, b) {
    return w.obstacles.every((o) => segRect(a.x, a.y, b.x - a.x, b.y - a.y, o, 5) === Infinity);
  }

  function freeSpot(w, pad, cx, cy, radius) {
    for (let i = 0; i < 60; i++) {
      const a = w.rng() * TAU, d = Math.sqrt(w.rng()) * radius;
      const x = clamp(cx + Math.cos(a) * d, 70, SIZE - 70), y = clamp(cy + Math.sin(a) * d, 70, SIZE - 70);
      if (w.obstacles.every((o) => x < o.x - pad || x > o.x + o.w + pad || y < o.y - pad || y > o.y + o.h + pad)) return { x, y };
    }
    return null;
  }

  function addPickup(w, kind, x, y) {
    w.pickups.push({ id: w.nextId++, kind, x, y, born: w.time });
  }

  function randomKind(w) {
    const r = w.rng();
    if (r < 0.28) return 'soin';
    if (r < 0.46) return 'bouclier';
    const guns = ['mitraille', 'pompe', 'rail', 'roquette'];
    return guns[Math.floor(w.rng() * guns.length)];
  }

  function create({ seed = 1, bots = 11, level = 'normal', player = null } = {}) {
    const w = {
      rng: mulberry(seed), time: 0, nextId: 1, level: LEVELS[level],
      robots: [], bullets: [], pickups: [], obstacles: [], events: [],
      zone: { x: SIZE / 2, y: SIZE / 2, r: 1750, phase: 0, shrinking: false, t: PHASES[0].wait, dps: PHASES[0].dps },
      nextDrop: 7, player: null, winner: null,
    };
    const total = bots + (player ? 1 : 0);
    const spin = w.rng() * TAU;
    const spawns = Array.from({ length: total }, (_, i) => {
      const a = spin + (i / total) * TAU;
      return { x: SIZE / 2 + Math.cos(a) * 980, y: SIZE / 2 + Math.sin(a) * 980 };
    });

    for (let i = 0; i < 500 && w.obstacles.length < 24; i++) {
      const long = 130 + w.rng() * 130, short = 70 + w.rng() * 30, flip = w.rng() < 0.5;
      const o = { w: flip ? long : short, h: flip ? short : long, tint: Math.floor(w.rng() * 4) };
      o.x = 110 + w.rng() * (SIZE - 220 - o.w);
      o.y = 110 + w.rng() * (SIZE - 220 - o.h);
      const gap = 100;
      const clash = w.obstacles.some((p) => o.x < p.x + p.w + gap && o.x + o.w + gap > p.x && o.y < p.y + p.h + gap && o.y + o.h + gap > p.y)
        || spawns.some((s) => s.x > o.x - 80 && s.x < o.x + o.w + 80 && s.y > o.y - 80 && s.y < o.y + o.h + 80);
      if (!clash) w.obstacles.push(o);
    }

    const names = NAMES.slice();
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(w.rng() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    const types = Object.keys(CHASSIS);
    spawns.forEach((s, i) => {
      const mine = player && i === 0;
      const type = mine ? player : types[Math.floor(w.rng() * types.length)];
      const c = CHASSIS[type];
      const face = Math.atan2(SIZE / 2 - s.y, SIZE / 2 - s.x);
      const r = {
        id: w.nextId++, name: mine ? 'Toi' : names[i % names.length], type, isPlayer: !!mine,
        color: mine ? PLAYER_COLOR : COLORS[i % COLORS.length],
        x: s.x, y: s.y, px: s.x, py: s.y, vx: 0, vy: 0, aim: face, body: face, radius: c.radius,
        hp: c.hp, maxHp: c.hp, shield: 0, weapon: 'canon', ammo: Infinity, cool: 0.6, dashCd: 0, dashT: 0, rammed: false,
        alive: true, kills: 0, dealt: 0, place: 0, killer: null, flash: 0,
        input: { mx: 0, my: 0, aim: face, fire: false, dash: false },
        ai: { think: w.rng() * 0.3, target: null, seen: 0, err: 0, side: w.rng() < 0.5 ? 1 : -1, goal: null, sx: s.x, sy: s.y, check: 1, strafe: 1 },
      };
      if (mine) w.player = r;
      w.robots.push(r);
    });

    for (let i = 0; i < 18; i++) {
      const p = freeSpot(w, 30, SIZE / 2, SIZE / 2, 1000);
      if (p) addPickup(w, randomKind(w), p.x, p.y);
    }
    pickNextZone(w);
    return w;
  }

  function pickNextZone(w) {
    const z = w.zone, p = PHASES[z.phase];
    const a = w.rng() * TAU;
    // Le nouveau cercle est entièrement dans l'ancien, et dans l'arène.
    const d = w.rng() * Math.max(0, Math.min(z.r, SIZE / 2) - p.r) * 0.8;
    const m = Math.min(p.r, SIZE / 2);
    z.nx = clamp(z.x + Math.cos(a) * d, m, SIZE - m);
    z.ny = clamp(z.y + Math.sin(a) * d, m, SIZE - m);
    z.nr = p.r;
  }

  function stepZone(w) {
    const z = w.zone;
    if (z.phase >= PHASES.length) return;
    const p = PHASES[z.phase];
    z.t -= STEP;
    if (z.shrinking) {
      const k = clamp(1 - z.t / p.shrink, 0, 1);
      z.x = z.ox + (z.nx - z.ox) * k;
      z.y = z.oy + (z.ny - z.oy) * k;
      z.r = z.or + (z.nr - z.or) * k;
    }
    if (z.t > 0) return;
    if (!z.shrinking) {
      Object.assign(z, { shrinking: true, t: p.shrink, ox: z.x, oy: z.y, or: z.r, dps: p.dps });
      w.events.push({ type: 'zone' });
    } else {
      z.shrinking = false;
      z.phase++;
      if (z.phase < PHASES.length) {
        z.t = PHASES[z.phase].wait;
        pickNextZone(w);
      } else z.t = 0;
    }
  }

  const aliveCount = (w) => w.robots.reduce((n, r) => n + (r.alive ? 1 : 0), 0);

  function hurt(w, r, amount, src, cause) {
    if (!r.alive || w.winner) return;
    if (src && src !== r && !src.isPlayer) amount *= r.isPlayer ? w.level.dmg : BOT_VS_BOT;
    const soak = cause === 'zone' ? 0 : Math.min(r.shield, amount);
    r.shield -= soak;
    const taken = Math.min(r.hp, amount - soak);
    r.hp -= amount - soak;
    if (cause !== 'zone') {
      r.flash = 0.1;
      w.events.push({ type: 'hit', x: r.x, y: r.y, amount, shield: soak > 0, target: r, src });
    }
    if (src && src !== r) src.dealt += taken + soak;
    if (r.hp > 0) return;

    r.hp = 0;
    r.alive = false;
    r.place = aliveCount(w) + 1;
    r.killer = src && src !== r ? src : null;
    if (r.killer) r.killer.kills++;
    w.events.push({ type: 'death', x: r.x, y: r.y, robot: r, killer: r.killer, cause });
    addPickup(w, r.weapon !== 'canon' && w.rng() < 0.5 ? r.weapon : 'soin', r.x, r.y);
    if (r.place === 2) {
      w.winner = w.robots.find((o) => o.alive);
      w.winner.place = 1;
      w.events.push({ type: 'win', robot: w.winner });
    }
  }

  function shoot(w, r) {
    const g = WEAPONS[r.weapon];
    r.cool = g.rate;
    // Départ au centre du robot : le canon peut dépasser dans un mur sans tirer au travers.
    for (let i = 0; i < g.n; i++) {
      const fan = g.n > 1 ? (i / (g.n - 1) - 0.5) * 2 * g.spread : (w.rng() - 0.5) * 2 * g.spread;
      const a = r.aim + fan;
      w.bullets.push({ x: r.x, y: r.y, px: r.x, py: r.y, a, vx: Math.cos(a) * g.speed, vy: Math.sin(a) * g.speed, left: g.range, weapon: r.weapon, owner: r });
    }
    w.events.push({ type: 'shot', x: r.x + Math.cos(r.aim) * (r.radius + 14), y: r.y + Math.sin(r.aim) * (r.radius + 14), a: r.aim, weapon: r.weapon, src: r });
    if (--r.ammo <= 0) {
      r.weapon = 'canon';
      r.ammo = Infinity;
    }
  }

  function explode(w, x, y, g, owner) {
    w.events.push({ type: 'boom', x, y, r: g.splash });
    for (const r of w.robots) {
      if (!r.alive) continue;
      const d = Math.max(0, Math.hypot(r.x - x, r.y - y) - r.radius);
      if (d > g.splash) continue;
      const k = 1 - 0.6 * (d / g.splash);
      const a = Math.atan2(r.y - y, r.x - x);
      r.vx += Math.cos(a) * 320 * k;
      r.vy += Math.sin(a) * 320 * k;
      hurt(w, r, g.dmg * k * (r === owner ? 0.4 : 1), owner, 'roquette');
    }
  }

  function stepBullets(w) {
    w.bullets = w.bullets.filter((b) => {
      const g = WEAPONS[b.weapon];
      const part = Math.min(1, b.left / (g.speed * STEP));
      const dx = b.vx * STEP * part, dy = b.vy * STEP * part;
      let t = Infinity, victim = null;
      for (const o of w.obstacles) t = Math.min(t, segRect(b.x, b.y, dx, dy, o, 0));
      for (const r of w.robots) {
        if (!r.alive || r === b.owner) continue;
        const k = segCircle(b.x, b.y, dx, dy, r.x, r.y, r.radius + 3);
        if (k < t) { t = k; victim = r; }
      }
      b.px = b.x;
      b.py = b.y;
      const k = Math.min(t, 1);
      b.x += dx * k;
      b.y += dy * k;
      b.left -= g.speed * STEP;
      const out = b.x < 0 || b.y < 0 || b.x > SIZE || b.y > SIZE;
      if (t === Infinity && b.left > 0 && !out) return true;
      if (g.splash) explode(w, b.x, b.y, g, b.owner);
      else if (victim) {
        victim.vx += (b.vx / g.speed) * g.dmg * 4;
        victim.vy += (b.vy / g.speed) * g.dmg * 4;
        hurt(w, victim, g.dmg, b.owner, b.weapon);
      } else if (t !== Infinity) w.events.push({ type: 'spark', x: b.x, y: b.y, a: b.a + Math.PI });
      return false;
    });
  }

  function collide(w, r) {
    r.x = clamp(r.x, r.radius, SIZE - r.radius);
    r.y = clamp(r.y, r.radius, SIZE - r.radius);
    for (const o of w.obstacles) {
      const cx = clamp(r.x, o.x, o.x + o.w), cy = clamp(r.y, o.y, o.y + o.h);
      const dx = r.x - cx, dy = r.y - cy, d = Math.hypot(dx, dy);
      if (d >= r.radius) continue;
      if (d > 0) {
        r.x = cx + (dx / d) * r.radius;
        r.y = cy + (dy / d) * r.radius;
      } else {
        // Centre dans l'obstacle : sortie par le côté le plus proche.
        const sides = [r.x - o.x, o.x + o.w - r.x, r.y - o.y, o.y + o.h - r.y];
        const i = sides.indexOf(Math.min(...sides));
        if (i === 0) r.x = o.x - r.radius;
        else if (i === 1) r.x = o.x + o.w + r.radius;
        else if (i === 2) r.y = o.y - r.radius;
        else r.y = o.y + o.h + r.radius;
      }
    }
  }

  function stepRobot(w, r) {
    const c = CHASSIS[r.type], i = r.input;
    r.px = r.x;
    r.py = r.y;
    r.cool -= STEP;
    r.dashCd = Math.max(0, r.dashCd - STEP);
    r.dashT = Math.max(0, r.dashT - STEP);
    r.flash = Math.max(0, r.flash - STEP);
    r.aim = i.aim;
    let m = Math.hypot(i.mx, i.my);
    const k = m > 1 ? 1 / m : 1;
    const mx = i.mx * k, my = i.my * k;
    m = Math.min(m, 1);
    if (i.dash && r.dashCd === 0) {
      const a = m > 0.1 ? Math.atan2(my, mx) : r.aim;
      r.vx = Math.cos(a) * 860;
      r.vy = Math.sin(a) * 860;
      r.dashT = 0.2;
      r.dashCd = c.dash;
      r.rammed = false;
      w.events.push({ type: 'dash', x: r.x, y: r.y, src: r });
    }
    if (r.dashT === 0) {
      const grip = 1 - Math.exp(-9 * STEP);
      r.vx += (mx * c.speed - r.vx) * grip;
      r.vy += (my * c.speed - r.vy) * grip;
    }
    if (Math.hypot(r.vx, r.vy) > 25) r.body += angDiff(Math.atan2(r.vy, r.vx), r.body) * 0.18;
    r.x += r.vx * STEP;
    r.y += r.vy * STEP;
    collide(w, r);
    if (i.fire && r.cool <= 0) shoot(w, r);
    if (Math.hypot(r.x - w.zone.x, r.y - w.zone.y) > w.zone.r) hurt(w, r, w.zone.dps * STEP, null, 'zone');
  }

  function stepContacts(w) {
    const list = w.robots.filter((r) => r.alive);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const d = dist(a, b) || 0.01, gap = a.radius + b.radius - d;
      if (gap <= 0) continue;
      const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
      const ma = CHASSIS[a.type].mass, mb = CHASSIS[b.type].mass;
      a.x -= nx * gap * mb / (ma + mb);
      a.y -= ny * gap * mb / (ma + mb);
      b.x += nx * gap * ma / (ma + mb);
      b.y += ny * gap * ma / (ma + mb);
      for (const [p, q, s, mp] of [[a, b, 1, ma], [b, a, -1, mb]]) {
        if (p.dashT > 0 && !p.rammed) {
          p.rammed = true;
          q.vx += nx * s * 480 * mp;
          q.vy += ny * s * 480 * mp;
          hurt(w, q, 20 * mp, p, 'percussion');
        }
      }
      collide(w, a);
      collide(w, b);
    }
  }

  function stepPickups(w) {
    w.pickups = w.pickups.filter((p) => {
      const r = w.robots.find((o) => o.alive && dist(o, p) < o.radius + 20
        && !(p.kind === 'soin' && o.hp >= o.maxHp) && !(p.kind === 'bouclier' && o.shield >= 60));
      if (!r) return true;
      if (p.kind === 'soin') r.hp = Math.min(r.maxHp, r.hp + 40);
      else if (p.kind === 'bouclier') r.shield = Math.min(60, r.shield + 40);
      else {
        r.ammo = WEAPONS[p.kind].ammo + (r.weapon === p.kind ? r.ammo : 0);
        r.weapon = p.kind;
      }
      w.events.push({ type: 'pickup', x: r.x, y: r.y, kind: p.kind, src: r });
      return false;
    });
    w.nextDrop -= STEP;
    if (w.nextDrop <= 0) {
      w.nextDrop = 5;
      const z = w.zone;
      const p = w.pickups.length < 20 && z.nr > 0 && freeSpot(w, 30, z.nx, z.ny, z.nr * 0.9);
      if (p) addPickup(w, randomKind(w), p.x, p.y);
    }
  }

  // --- Intelligence des bots -------------------------------------------------

  function clearWay(w, r, a) {
    const dx = Math.cos(a) * 115, dy = Math.sin(a) * 115;
    const ex = r.x + dx, ey = r.y + dy;
    if (ex < r.radius || ey < r.radius || ex > SIZE - r.radius || ey > SIZE - r.radius) return false;
    return w.obstacles.every((o) => {
      const t = segRect(r.x, r.y, dx, dy, o, r.radius - 1);
      if (t === Infinity) return true;
      // Déjà collé à l'obstacle : seule compte la direction qui s'en éloigne.
      return t === 0 && dx * (o.x + o.w / 2 - r.x) + dy * (o.y + o.h / 2 - r.y) < 0;
    });
  }

  function steer(w, r, dx, dy) {
    const i = r.input;
    if (Math.hypot(dx, dy) < 0.01) { i.mx = i.my = 0; return; }
    const a = Math.atan2(dy, dx), s = r.ai.side;
    for (const off of [0, 0.45, 0.9, 1.35, -0.45, -0.9, -1.35, 1.9, -1.9, 2.6]) {
      if (clearWay(w, r, a + off * s)) {
        i.mx = Math.cos(a + off * s);
        i.my = Math.sin(a + off * s);
        return;
      }
    }
    i.mx = Math.cos(a);
    i.my = Math.sin(a);
  }

  function nearest(list, r, max) {
    let best = null, bd = max;
    for (const p of list) {
      const d = dist(p, r);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function think(w, r) {
    const ai = r.ai, z = w.zone;
    let best = null, score = Infinity;
    for (const o of w.robots) {
      if (!o.alive || o === r) continue;
      const d = dist(o, r);
      if (d > SIGHT) continue;
      const s = d + (o.hp / o.maxHp) * 150 + (sees(w, r, o) ? 0 : 500) - (o === ai.target ? 120 : 0);
      if (s < score) { score = s; best = o; }
    }
    if (best !== ai.target) ai.seen = 0;
    ai.target = best;
    ai.err = (w.rng() + w.rng() - 1) * 2 * w.level.err;
    if (w.rng() < 0.15) ai.strafe *= -1;

    const inside = (p) => Math.hypot(p.x - z.x, p.y - z.y) < z.r - 40;
    const loot = w.pickups.filter(inside);
    const hurtBad = r.hp < r.maxHp * 0.45;
    // Marge de sécurité : partir assez tôt pour rejoindre le prochain cercle.
    const toNext = Math.hypot(r.x - z.nx, r.y - z.ny) - z.nr * 0.8;
    const time = z.shrinking ? z.t * 0.5 : z.t + 3;
    ai.goal = null;
    ai.urgent = false;
    if (!inside(r) || (toNext > 0 && toNext / CHASSIS[r.type].speed > time * 0.7)) {
      ai.goal = { x: z.nx, y: z.ny };
      ai.urgent = true;
    } else if (hurtBad) {
      ai.goal = nearest(loot.filter((p) => p.kind === 'soin' || (p.kind === 'bouclier' && r.shield < 20)), r, 900);
      ai.urgent = !!ai.goal;
    }
    if (!ai.goal && r.weapon === 'canon') ai.goal = nearest(loot.filter((p) => WEAPONS[p.kind]), r, best ? 260 : 900);
    if (!ai.goal && r.shield < 30) ai.goal = nearest(loot.filter((p) => p.kind === 'bouclier'), r, best ? 220 : 700);
    if (!ai.goal && !best) {
      if (!ai.roam || dist(ai.roam, r) < 90 || !inside(ai.roam)) ai.roam = freeSpot(w, 40, z.nx, z.ny, Math.max(60, z.nr * 0.8)) || { x: z.nx, y: z.ny };
      ai.goal = ai.roam;
    }
  }

  function stepBot(w, r) {
    const ai = r.ai, i = r.input;
    ai.think -= STEP;
    if (ai.think <= 0) {
      ai.think = 0.22 + w.rng() * 0.12;
      think(w, r);
    }
    ai.check -= STEP;
    if (ai.check <= 0) {
      if (Math.hypot(i.mx, i.my) > 0.5 && Math.hypot(r.x - ai.sx, r.y - ai.sy) < 35) ai.side *= -1;
      ai.sx = r.x;
      ai.sy = r.y;
      ai.check = 0.8;
    }
    i.fire = false;
    i.dash = false;
    const t = ai.target && ai.target.alive ? ai.target : null;
    let mx = 0, my = 0;
    if (ai.goal) {
      mx = ai.goal.x - r.x;
      my = ai.goal.y - r.y;
      const d = Math.hypot(mx, my) || 1;
      mx /= d;
      my /= d;
      if (d < 12) mx = my = 0;
      if (ai.urgent && d > 350 && w.rng() < 0.01) i.dash = true;
    }
    if (t) {
      const g = WEAPONS[r.weapon], d = dist(r, t) || 1;
      const nx = (t.x - r.x) / d, ny = (t.y - r.y) / d;
      const los = sees(w, r, t);
      ai.seen = los ? ai.seen + STEP : 0;
      const lead = (d / g.speed) * 0.85;
      const want = Math.atan2(t.y + t.vy * lead - r.y, t.x + t.vx * lead - r.x) + ai.err;
      const gap = angDiff(want, i.aim);
      i.aim += clamp(gap, -7 * STEP, 7 * STEP);
      i.fire = w.time > TRUCE && los && d < g.range * 0.95 && Math.abs(gap) < 0.2 && ai.seen > w.level.react;
      if (!ai.goal) {
        const push = !los || d > g.want * 1.15 ? 1 : d < g.want * 0.7 ? -1 : 0;
        const strafe = los ? 0.8 * ai.strafe : 0;
        mx = nx * push - ny * strafe;
        my = ny * push + nx * strafe;
        const charge = d < 190 && r.hp > t.hp * 0.8 && w.rng() < 0.02;
        if (charge) { mx = nx; my = ny; }
        if (charge || (r.flash > 0 && w.rng() < 0.05)) i.dash = true;
      }
    } else if (mx || my) i.aim += angDiff(Math.atan2(my, mx), i.aim) * 0.08;
    steer(w, r, mx, my);
  }

  // Avance la partie d'un pas fixe. L'appelant vide w.events après lecture.
  function step(w) {
    w.time += STEP;
    stepZone(w);
    for (const r of w.robots) if (r.alive) {
      if (!r.isPlayer) stepBot(w, r);
      stepRobot(w, r);
    }
    stepContacts(w);
    stepBullets(w);
    stepPickups(w);
  }

  const Sim = { SIZE, STEP, CHASSIS, WEAPONS, LEVELS, PHASES, PLAYER_COLOR, create, step, BOT_VS_BOT, hurt, aliveCount, segRect, segCircle };
  root.Sim = Sim;
  if (typeof module !== 'undefined') module.exports = Sim;
})(globalThis);
