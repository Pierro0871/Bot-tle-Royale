// Règles du duel : aucune dépendance au navigateur, donc testable avec Node.
// Tous les réglages d'équilibrage sont dans les tableaux ci-dessous.
// Le sol est le plan (x, y), z est la hauteur, a l'orientation du robot.
(function (root) {
  'use strict';

  const SIZE = 900;
  const MID = SIZE / 2;
  const STEP = 1 / 60;
  const TAU = Math.PI * 2;
  const TIME = 120;
  const GRAVITY = 1100;

  // reach : distance du centre du robot au centre de son arme ; wr : rayon touché par l'arme.
  const ROBOTS = {
    cyclone: { name: 'Cyclone', arm: 'Barre rotative', desc: 'Lance sa barre, puis cogne très fort', weapon: 'barre', hp: 100, speed: 250, turn: 4.4, mass: 1, r: 36, reach: 42, wr: 27 },
    scalpel: { name: 'Scalpel', arm: 'Scie circulaire', desc: 'Découpe tant que la lame touche', weapon: 'scie', hp: 112, speed: 285, turn: 5.2, mass: 1, r: 35, reach: 46, wr: 17 },
    rouleau: { name: 'Rouleau', arm: 'Tambour denté', desc: 'Mord et projette en l’air', weapon: 'tambour', hp: 106, speed: 265, turn: 4.8, mass: 1.05, r: 36, reach: 38, wr: 18 },
    enclume: { name: 'Enclume', arm: 'Marteau', desc: 'Lent, blindé, frappe par le dessus', weapon: 'marteau', hp: 128, speed: 225, turn: 4.2, mass: 1.35, r: 38, reach: 58, wr: 20 },
    catapulte: { name: 'Catapulte', arm: 'Vérin retourneur', desc: 'Retourne l’adversaire comme une crêpe', weapon: 'verin', hp: 100, speed: 300, turn: 5, mass: 1.2, r: 37, reach: 40, wr: 15 },
    machoire: { name: 'Mâchoire', arm: 'Pince hydraulique', desc: 'Attrape, broie et traîne vers les pièges', weapon: 'pince', hp: 124, speed: 255, turn: 4.8, mass: 1.25, r: 37, reach: 44, wr: 15 },
    brasier: { name: 'Brasier', arm: 'Lance-flammes', desc: 'Brûle à distance, mais son réservoir se vide vite', weapon: 'flamme', hp: 112, speed: 255, turn: 4.8, mass: 1.1, r: 36, reach: 46, wr: 15 },
    vrille: { name: 'Vrille', arm: 'Foreuse à piston', desc: 'Perce le blindage, même de face', weapon: 'foret', hp: 118, speed: 260, turn: 4.6, mass: 1.2, r: 36, reach: 62, wr: 13 },
    toupie: { name: 'Toupie', arm: 'Coque tournante', desc: 'Frappe de tous les côtés à la fois', weapon: 'coque', hp: 108, speed: 235, turn: 4.4, mass: 1.1, r: 37, reach: 0, wr: 44 },
  };

  // Pièces d'atelier. speed, turn, mass, hp multiplient les valeurs du robot.
  const MOVES = {
    roues: { name: 'Roues', desc: 'Vives et simples' },
    chenilles: { name: 'Chenilles', desc: 'Encaissent les chocs sans reculer', speed: 0.9, turn: 0.9, push: 0.55, mass: 1.1 },
    pattes: { name: 'Pattes d’araignée', desc: 'Marchent de côté, enjambent les scies', speed: 0.8, hp: 0.92, strafe: true, hazard: 0.35, right: 0.55 },
  };
  const FRONTS = {
    aucun: { name: 'Rien', desc: 'Plus léger, plus rapide', speed: 1.07 },
    pelle: { name: 'Pelle', desc: 'Fonce dedans : l’autre décolle, ou se retourne avec de l’élan', min: 140, cool: 1.8 },
    fourches: { name: 'Fourches', desc: 'Glissent dessous et portent l’autre sans qu’il puisse rouler', min: 70, cool: 2.6, carry: 0.95 },
    pointes: { name: 'Pointes', desc: 'Chaque charge fait mal', min: 130, cool: 0.6, ram: 0.024 },
  };
  const GUARDS = {
    aucune: { name: 'Aucune', desc: 'Plus léger, plus rapide', speed: 1.04 },
    acier: { name: 'Plaques d’acier', desc: 'Moins de dégâts partout, mais plus lourd', speed: 0.9, mass: 1.12, all: 0.85 },
    jupe: { name: 'Jupe blindée', desc: 'Protège les flancs et l’arrière', speed: 0.97, sides: 0.72 },
    arceau: { name: 'Arceau', desc: 'Se redresse aussitôt, amortit marteaux et pilons', top: 0.5, right: 0.3 },
    reactif: { name: 'Briques réactives', desc: 'Absorbent les trois premiers gros chocs', bricks: 3, absorb: 0.3 },
  };
  // uses : nombre d'utilisations par combat.
  const TOOLS = {
    turbo: { name: 'Turbo', desc: 'Coup d’accélérateur', cool: 3 },
    grappin: { name: 'Grappin', desc: 'Harponne l’autre et le tire vers toi', cool: 5.5, range: 430, dmg: 2 },
    saut: { name: 'Saut', desc: 'Bondit, et écrase ce qui est dessous', cool: 3.2, dmg: 16 },
    bouclier: { name: 'Bouclier', desc: 'Presque invulnérable un court instant', cool: 8, time: 1.5, block: 0.2 },
    soin: { name: 'Réparation', desc: 'Répare la coque, deux fois par combat', cool: 6, uses: 2, heal: 15 },
    mine: { name: 'Mines', desc: 'Pose une mine derrière toi', cool: 5, dmg: 9 },
  };
  const PARTS = { move: MOVES, front: FRONTS, guard: GUARDS, tool: TOOLS };
  const STOCK = { type: 'scalpel', move: 'roues', front: 'aucun', guard: 'aucune', tool: 'turbo' };

  // Complète un montage (ou un simple nom de robot) et remplace les pièces inconnues.
  function fit(build) {
    const b = { ...STOCK, ...(typeof build === 'string' ? { type: build } : build) };
    if (!Object.hasOwn(ROBOTS, b.type)) b.type = STOCK.type;
    for (const k in PARTS) if (!Object.hasOwn(PARTS[k], b[k])) b[k] = STOCK[k];
    return { type: b.type, move: b.move, front: b.front, guard: b.guard, tool: b.tool };
  }

  function stats(build) {
    const c = ROBOTS[build.type], parts = Object.keys(PARTS).map((k) => PARTS[k][build[k]]);
    const all = (k) => parts.reduce((v, p) => v * (p[k] || 1), 1);
    return { hp: Math.round(c.hp * all('hp')), speed: c.speed * all('speed'), turn: c.turn * all('turn'), mass: c.mass * all('mass'), push: all('push'), right: all('right') };
  }

  // up : temps pour lancer l'arme ; dmg : dégâts à pleine puissance (par seconde si dps).
  const WEAPONS = {
    barre: { spins: true, up: 3.6, dmg: 10, push: 460, lift: 190, recoil: 230 },
    tambour: { spins: true, up: 3, dmg: 5.5, push: 250, lift: 300, recoil: 110 },
    scie: { spins: true, up: 0.45, dps: 17.5 },
    marteau: { cool: 1.15, delay: 0.14, dmg: 18, push: 90, stun: 0.3 },
    verin: { cool: 2.4, delay: 0.05, dmg: 4, push: 240, lift: 480 },
    pince: { cool: 2.4, delay: 0.08, dmg: 4, dps: 13, hold: 1.7 },
    flamme: { range: 170, cone: 0.4, dps: 15, burn: 3, empty: 2.2, fill: 3 },
    foret: { cool: 1.4, delay: 0.12, dmg: 18, push: 190, pierce: true },
    coque: { spins: true, around: true, up: 3.6, dmg: 10, push: 420, lift: 170, recoil: 330 },
  };

  // dmg : dégâts reçus par le joueur contre l'ordinateur.
  const LEVELS = {
    facile: { name: 'Facile', react: 0.42, wobble: 0.6, dmg: 0.6 },
    normal: { name: 'Normal', react: 0.2, wobble: 0.3, dmg: 0.85 },
    difficile: { name: 'Difficile', react: 0.06, wobble: 0.08, dmg: 1 },
  };

  const SAWS = { cycle: 7.6, warn: 0.9, up: 1.9, dps: 14, r: 24 };
  const HAMMERS = { zone: 88, windup: 0.6, cool: 2.4, dmg: 12 };
  const SCREWS = { depth: 24, dps: 8 };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const turnTo = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  function mulberry(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // builds : montages [rouge, bleu] ; humans : lesquels sont joués par une personne.
  function create({ seed = 1, builds = ['cyclone', 'enclume'], humans = [true, false], level = 'normal' } = {}) {
    const w = { rng: mulberry(seed), time: 0, left: TIME, level: LEVELS[level], events: [], over: null, bots: [], mines: [] };
    builds.forEach((raw, i) => {
      const build = fit(raw), { type } = build, c = ROBOTS[type], q = stats(build), x = MID + (i ? 270 : -270), a = i ? Math.PI : 0;
      w.bots.push({
        side: i, type, build, name: c.name, human: humans[i], r: c.r, hp: q.hp, maxHp: q.hp,
        speed: q.speed, turn: q.turn, mass: q.mass, push: q.push, right: q.right,
        x, y: MID, z: 0, a, px: x, py: MID, pz: 0, pa: a, vx: 0, vy: 0, vz: 0, av: 0,
        spin: 0, cool: 0, act: -1, struck: false, hitCd: 0, hold: 0, held: false,
        toss: false, flipped: 0, stun: 0, boostT: 0, toolCd: 0, uses: TOOLS[build.tool].uses || Infinity, flash: 0,
        fuel: 1, firing: false, burn: 0, bricks: GUARDS[build.guard].bricks || 0, shield: 0, jump: false,
        frontCd: 0, perch: 0, hook: 0, tick: 0, dealt: 0,
        input: { mx: 0, my: 0, fire: false, boost: false },
        ai: { t: 0, ready: 0, flank: 1, wob: 0 },
      });
    });
    w.saws = [[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([sx, sy], i) => ({ x: MID + sx * 165, y: MID + sy * 165, shift: i * SAWS.cycle / 4, h: 0, warn: false }));
    w.hammers = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([sx, sy]) => ({ x: sx ? SIZE - 66 : 66, y: sy ? SIZE - 66 : 66, t: 0, cool: 0 }));
    return w;
  }

  const other = (w, b) => w.bots[1 - b.side];
  const fighting = (b) => b.z < 6 && !b.flipped && b.stun <= 0 && !b.held && b.perch <= 0;

  function tip(b) {
    const c = ROBOTS[b.type];
    return { x: b.x + Math.cos(b.a) * c.reach, y: b.y + Math.sin(b.a) * c.reach };
  }

  // L'arme de b touche-t-elle f ?
  function touches(b, f, extra = 0) {
    const p = tip(b);
    return f.z < 34 && Math.hypot(p.x - f.x, p.y - f.y) < ROBOTS[b.type].wr + f.r + extra;
  }

  // Blindage : épais devant, fin derrière. (x, y) est l'origine du coup.
  function armour(b, x, y) {
    const k = Math.cos(turnTo(Math.atan2(y - b.y, x - b.x), b.a));
    const v = b.flipped ? 1.25 : k > 0.6 ? 0.75 : k < -0.5 ? 1.3 : 1;
    return Math.min(v, GUARDS[b.build.guard].sides || 9);
  }

  function hurt(w, b, amount, src, cause, x = b.x, y = b.y) {
    // w.ghost : copie de l'invité en ligne, où seul l'état reçu décide des dégâts.
    if (w.over || w.ghost || amount <= 0) return 0;
    if (b.human && w.bots.some((o) => !o.human)) amount *= w.level.dmg;
    const g = GUARDS[b.build.guard];
    amount *= g.all || 1;
    if (g.top && (cause === 'marteau' || cause === 'pilon')) amount *= g.top;
    if (cause === 'sol' || cause === 'vis') amount *= MOVES[b.build.move].hazard || 1;
    if (b.shield > 0) amount *= TOOLS.bouclier.block;
    else if (b.bricks > 0 && amount > 4) {
      b.bricks--;
      amount *= g.absorb;
      w.events.push({ type: 'brick', bot: b, x, y });
    }
    amount = Math.min(b.hp, amount);
    b.hp -= amount;
    if (src) src.dealt += amount;
    if (amount > 2) b.flash = 0.1;
    w.events.push({ type: 'hit', bot: b, src, amount, cause, x, y, z: b.z + 24 });
    if (b.hp <= 0) end(w, other(w, b), 'ko', cause);
    return amount;
  }

  function end(w, winner, by, cause) {
    w.over = { winner, by, cause };
    w.events.push({ type: 'over', winner, by, loser: winner ? other(w, winner) : null });
  }

  function release(b, f) {
    b.hold = 0;
    f.held = false;
  }

  function stepWeapon(w, b, f) {
    const c = ROBOTS[b.type], g = WEAPONS[c.weapon], ok = fighting(b);
    let p = tip(b), cos = Math.cos(b.a), sin = Math.sin(b.a);
    b.cool = Math.max(0, b.cool - STEP);
    b.hitCd = Math.max(0, b.hitCd - STEP);
    if (g.spins) {
      const on = b.input.fire && !b.flipped && b.hp > 0;
      b.spin = clamp(b.spin + (on ? STEP / g.up : -STEP / 3), 0, 1);
      if (!ok || !touches(b, f)) return;
      if (g.around) {
        // Frappe là où l'adversaire se trouve, pas seulement devant.
        const a = Math.atan2(f.y - b.y, f.x - b.x);
        cos = Math.cos(a);
        sin = Math.sin(a);
        p = { x: b.x + cos * b.r, y: b.y + sin * b.r };
      }
      if (g.dps) {
        if (b.spin < 0.3) return;
        // La lame accroche : l'adversaire est freiné pendant la découpe.
        f.vx *= 0.93;
        f.vy *= 0.93;
        if (b.hitCd > 0) return;
        b.hitCd = 0.1;
        hurt(w, f, g.dps * 0.1 * b.spin * armour(f, p.x, p.y), b, 'scie', p.x, p.y);
      } else if (b.spin > 0.25 && b.hitCd <= 0) {
        const k = b.spin, side = c.weapon === 'barre' || g.around ? 0.6 : 0;
        b.hitCd = 0.4;
        b.spin *= 0.25;
        knock(f, (cos - sin * side) * g.push * k, (sin + cos * side) * g.push * k);
        f.av += (w.rng() < 0.5 ? -1 : 1) * 9 * k;
        toss(f, g.lift * k);
        knock(b, -cos * g.recoil * k, -sin * g.recoil * k);
        b.av -= side * 9 * k;
        hurt(w, f, g.dmg * k * k * armour(f, p.x, p.y), b, c.weapon, p.x, p.y);
      }
      return;
    }

    if (g.range) {
      b.firing = ok && b.input.fire && b.fuel > (b.firing ? 0 : 0.2);
      b.fuel = clamp(b.fuel + (b.firing ? -STEP / g.empty : STEP / g.fill), 0, 1);
      if (!b.firing || !scorched(b, f, g)) return;
      f.burn = 1.2;
      if (b.hitCd > 0) return;
      b.hitCd = 0.12;
      const d = Math.hypot(f.x - b.x, f.y - b.y) || 1;
      hurt(w, f, g.dps * 0.12 * armour(f, b.x, b.y), b, 'flamme', f.x - ((f.x - b.x) / d) * f.r, f.y - ((f.y - b.y) / d) * f.r);
      return;
    }

    if (b.hold > 0) {
      b.hold -= STEP;
      const d = c.reach + f.r * 0.72;
      f.x += (b.x + cos * d - f.x) * 0.3;
      f.y += (b.y + sin * d - f.y) * 0.3;
      f.vx = b.vx;
      f.vy = b.vy;
      if (b.hitCd <= 0) { b.hitCd = 0.2; hurt(w, f, g.dps * 0.2, b, 'pince', p.x, p.y); }
      if (b.hold <= 0 || !b.input.fire || !ok) {
        release(b, f);
        f.vx += cos * 170;
        f.vy += sin * 170;
        b.cool = g.cool;
      }
      return;
    }
    if (b.act >= 0) {
      b.act += STEP;
      if (!b.struck && b.act >= g.delay) {
        b.struck = true;
        const hit = ok && touches(b, f);
        w.events.push({ type: 'strike', bot: b, hit, x: p.x, y: p.y, weapon: c.weapon });
        if (hit) {
          knock(f, cos * (g.push || 0), sin * (g.push || 0));
          f.spin *= 0.45; // un choc franc freine l'arme rotative adverse
          if (g.stun) f.stun = Math.max(f.stun, g.stun);
          if (g.lift) toss(f, g.lift / Math.sqrt(f.mass));
          if (g.hold && f.z < 6) { b.hold = g.hold; b.hitCd = 0.2; f.held = true; if (f.hold > 0) release(f, b); }
          // Le marteau tombe sur le toit : le blindage avant ne protège pas.
          hurt(w, f, g.dmg * (c.weapon === 'marteau' ? 1 : g.pierce ? Math.max(1, armour(f, p.x, p.y)) : armour(f, p.x, p.y)), b, c.weapon, p.x, p.y);
        }
      }
      if (b.act > 0.5) b.act = -1;
    } else if (b.input.fire && ok && b.cool <= 0) {
      b.act = 0;
      b.struck = false;
      b.cool = g.cool;
      w.events.push({ type: 'swing', bot: b, weapon: c.weapon, x: b.x, y: b.y });
    }
  }

  const scorched = (b, f, g) => f.z < 40 && Math.hypot(f.x - b.x, f.y - b.y) < g.range + f.r
    && Math.abs(turnTo(Math.atan2(f.y - b.y, f.x - b.x), b.a)) < g.cone;

  function knock(b, x, y) {
    b.vx += x * b.push / b.mass;
    b.vy += y * b.push / b.mass;
  }

  function toss(b, v) {
    if (b.held) return;
    b.vz = Math.max(b.vz, v);
    if (v > 400) b.toss = true;
  }

  function useTool(w, b, f) {
    const g = TOOLS[b.build.tool], cos = Math.cos(b.a), sin = Math.sin(b.a), d = Math.hypot(f.x - b.x, f.y - b.y) || 1;
    const say = (type, more) => w.events.push({ type, bot: b, x: b.x, y: b.y, ...more });
    if (b.build.tool === 'soin' && b.hp >= b.maxHp) return;
    b.toolCd = g.cool;
    b.uses--;
    if (b.build.tool === 'turbo') {
      b.boostT = 0.32;
      say('boost');
    } else if (b.build.tool === 'grappin') {
      const hit = d < g.range && f.z < 40 && Math.abs(turnTo(Math.atan2(f.y - b.y, f.x - b.x), b.a)) < 0.4;
      b.hook = 0.4;
      b.hooked = hit;
      say('hook', { hit });
      if (hit) {
        const pull = Math.min(900, 260 + d * 1.9) / Math.sqrt(f.mass);
        f.vx = ((b.x - f.x) / d) * pull;
        f.vy = ((b.y - f.y) / d) * pull;
        f.stun = Math.max(f.stun, 0.25);
        hurt(w, f, g.dmg, b, 'grappin');
      }
    } else if (b.build.tool === 'saut') {
      const m = Math.hypot(b.input.mx, b.input.my), x = m > 0.1 ? b.input.mx / m : cos, y = m > 0.1 ? b.input.my / m : sin;
      b.vz = 440;
      b.jump = true;
      // Si l'adversaire est dans l'axe et à portée, le bond est dosé pour retomber dessus.
      const aim = d < 330 && ((f.x - b.x) * x + (f.y - b.y) * y) / d > 0.8, v = aim ? d / (2 * b.vz / GRAVITY) : 300;
      b.vx = aim ? ((f.x - b.x) / d) * v : x * v;
      b.vy = aim ? ((f.y - b.y) / d) * v : y * v;
      say('jump');
    } else if (b.build.tool === 'bouclier') {
      b.shield = g.time;
      say('shield');
    } else if (b.build.tool === 'soin') {
      b.hp = Math.min(b.maxHp, b.hp + g.heal);
      say('repair');
    } else {
      w.mines.push({ side: b.side, x: clamp(b.x - cos * (b.r + 14), 20, SIZE - 20), y: clamp(b.y - sin * (b.r + 14), 20, SIZE - 20), t: 0 });
      if (w.mines.filter((o) => o.side === b.side).length > 3) w.mines.splice(w.mines.findIndex((o) => o.side === b.side), 1);
      say('mine');
    }
  }

  function drive(w, b, f) {
    const i = b.input, strafe = MOVES[b.build.move].strafe;
    for (const k of ['toolCd', 'frontCd', 'shield', 'hook', 'burn']) b[k] = Math.max(0, b[k] - STEP);
    b.boostT = Math.max(0, b.boostT - STEP);
    b.stun = Math.max(0, b.stun - STEP);
    b.flash = Math.max(0, b.flash - STEP);
    const cos = Math.cos(b.a), sin = Math.sin(b.a);
    let thrust = 0, spin = 0;
    const can = fighting(b) && b.hp > 0;
    const m = Math.min(1, Math.hypot(i.mx, i.my));
    if (can && i.boost && b.toolCd <= 0 && b.uses > 0) useTool(w, b, f);
    if (strafe) {
      // Pattes : le corps fait toujours face, la marche va dans n'importe quel sens.
      if (b.z > 0) return;
      if (can) spin = clamp(turnTo(Math.atan2(f.y - b.y, f.x - b.x), b.a) * 8, -b.turn, b.turn) * (b.hold > 0 ? 0.6 : 1);
      b.av += (spin - b.av) * (can ? 0.2 : 0.05);
      const fast = b.boostT > 0 ? 2 : b.hold > 0 ? 0.7 : 1, k = 1 - Math.exp(-(can ? (b.boostT > 0 ? 14 : 6) : 2.5) * STEP);
      const go = can && m > 0.1 ? b.speed * fast / Math.max(1, Math.hypot(i.mx, i.my)) : 0;
      b.vx += (i.mx * go - b.vx) * k;
      b.vy += (i.my * go - b.vy) * k;
      return;
    }
    if (can && m > 0.1) {
      let diff = turnTo(Math.atan2(i.my, i.mx), b.a), dir = 1;
      const facing = Math.abs(turnTo(Math.atan2(f.y - b.y, f.x - b.x), b.a)) < 1;
      // Marche arrière : reculer face à l'adversaire garde l'arme pointée sur lui.
      if (Math.abs(diff) > 1.95 && facing) { diff = turnTo(diff + Math.PI, 0); dir = -0.8; }
      spin = clamp(diff * 9, -b.turn, b.turn);
      thrust = dir * b.speed * m * Math.max(0, Math.cos(diff));
    }
    if (b.boostT > 0 && can) thrust = (thrust < 0 ? -1 : 1) * b.speed * 2;
    if (b.hold > 0) { thrust *= 0.7; spin *= 0.6; }
    if (b.z > 0) return;
    b.av += (spin - b.av) * (can ? 0.2 : 0.05);
    let fwd = b.vx * cos + b.vy * sin, lat = -b.vx * sin + b.vy * cos;
    fwd += (thrust - fwd) * (1 - Math.exp(-(can ? (b.boostT > 0 ? 14 : 5) : 2.5) * STEP));
    lat *= Math.exp(-(can ? 7 : 2.5) * STEP);
    b.vx = fwd * cos - lat * sin;
    b.vy = fwd * sin + lat * cos;
  }

  function move(w, b) {
    Object.assign(b, { px: b.x, py: b.y, pz: b.z, pa: b.a });
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;
    b.a += b.av * STEP;
    if (b.z > 0 || b.vz > 0) {
      b.vz -= GRAVITY * STEP;
      b.z += b.vz * STEP;
      if (b.z <= 0) {
        const v = -b.vz;
        b.z = 0;
        b.vz = v > 260 ? v * 0.22 : 0;
        if (v > 160) w.events.push({ type: 'land', bot: b, x: b.x, y: b.y, v });
        if (b.jump) stomp(w, b);
        else if (v > 330) hurt(w, b, (v - 330) * 0.03, null, 'chute');
        if (b.toss) { b.toss = false; b.flipped = 1.1 * b.right; }
        b.jump = false;
      }
    } else if (b.flipped > 0) b.flipped = Math.max(0, b.flipped - STEP);

    // Parois ; à l'est et à l'ouest, des vis sans fin dépassent.
    for (const [p, v, pad] of [['x', 'vx', SCREWS.depth], ['y', 'vy', 0]]) {
      const lo = b.r + pad, hi = SIZE - b.r - pad;
      if (b[p] >= lo && b[p] <= hi) continue;
      const speed = Math.abs(b[v]), into = (b[p] < lo) === (b[v] < 0);
      b[p] = clamp(b[p], lo, hi);
      if (into) {
        if (speed > 330) {
          w.events.push({ type: 'wall', bot: b, x: b.x, y: b.y, v: speed });
          hurt(w, b, (speed - 330) * 0.03, null, 'paroi');
        }
        b[v] *= -0.35;
      }
      if (pad && b.z < 20) {
        b.vy += (b.x < MID ? 1 : -1) * 520 * STEP;
        b.grind = (b.grind || 0) + STEP;
        if (b.grind > 0.15) { b.grind = 0; hurt(w, b, SCREWS.dps * 0.15, null, 'vis', b.x < MID ? 20 : SIZE - 20, b.y); }
      }
    }
  }

  // Retombée d'un saut : écrase le robot qui se trouve dessous.
  function stomp(w, b) {
    const f = other(w, b), d = Math.hypot(f.x - b.x, f.y - b.y) || 1;
    if (f.z > 10 || d > b.r + f.r) return;
    f.stun = Math.max(f.stun, 0.35);
    hurt(w, f, TOOLS.saut.dmg * b.mass, b, 'saut', b.x, b.y);
  }

  // Pièce avant de p contre q ; rel : vitesse de rapprochement.
  function ramFront(w, p, q, rel) {
    const g = FRONTS[p.build.front], a = Math.atan2(q.y - p.y, q.x - p.x);
    const aligned = (b, dir) => Math.abs(turnTo(dir, b.a)) < 0.6;
    if (!g.min || rel < g.min || p.frontCd > 0 || !fighting(p) || q.z > 6 || q.held || !aligned(p, a)) return;
    const cos = Math.cos(p.a), sin = Math.sin(p.a), x = p.x + cos * p.r, y = p.y + sin * p.r;
    // Deux pièces basses face à face : aucune ne passe sous l'autre.
    const blocked = !g.ram && ['pelle', 'fourches'].includes(q.build.front) && aligned(q, a + Math.PI);
    p.frontCd = blocked ? 0.5 : g.cool;
    if (blocked) return;
    w.events.push({ type: 'scoop', bot: p, x, y, front: p.build.front });
    if (g.ram) hurt(w, q, (rel - 60) * g.ram * armour(q, x, y), p, 'pointes', x, y);
    else if (g.carry) {
      q.perch = g.carry;
      hurt(w, q, 1.5, p, 'fourches', x, y);
    } else {
      toss(q, Math.min(470, 215 + rel * 0.55) / Math.sqrt(q.mass));
      knock(q, cos * 130, sin * 130);
      hurt(w, q, 2.5, p, 'pelle', x, y);
    }
  }

  function carry(w, p, q) {
    if (q.perch <= 0) return;
    q.perch -= STEP;
    const cos = Math.cos(p.a), sin = Math.sin(p.a), d = p.r + q.r - 4;
    if (!fighting(p) || Math.hypot(q.x - p.x, q.y - p.y) > d + 40) { q.perch = 0; return; }
    q.x += (p.x + cos * d - q.x) * 0.25;
    q.y += (p.y + sin * d - q.y) * 0.25;
    q.vx = p.vx;
    q.vy = p.vy;
  }

  function stepMines(w) {
    w.mines = w.mines.filter((m) => {
      m.t += STEP;
      const f = w.bots[1 - m.side];
      if (m.t < 0.6 || f.z > 15 || Math.hypot(f.x - m.x, f.y - m.y) > f.r + 10) return true;
      w.events.push({ type: 'blast', x: m.x, y: m.y });
      toss(f, 430 / Math.sqrt(f.mass));
      hurt(w, f, TOOLS.mine.dmg, w.bots[m.side], 'mine', m.x, m.y);
      return false;
    });
  }

  function bump(w) {
    const [a, b] = w.bots;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 0.01, gap = a.r + b.r - d;
    // En retombant d'un saut, on écrase au contact du toit au lieu de glisser sur le côté.
    for (const [p, q] of [[a, b], [b, a]]) if (p.jump && p.vz < 0 && gap > 0) {
      if (p.z > 34) return;
      stomp(w, p);
      p.jump = false;
      p.vz = 150;
    }
    if (gap <= 0 || Math.abs(a.z - b.z) > 34) return;
    const ma = a.mass, mb = b.mass, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
    a.x -= nx * gap * mb / (ma + mb);
    a.y -= ny * gap * mb / (ma + mb);
    b.x += nx * gap * ma / (ma + mb);
    b.y += ny * gap * ma / (ma + mb);
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0 || a.hold > 0 || b.hold > 0 || a.perch > 0 || b.perch > 0) return;
    ramFront(w, a, b, rel);
    ramFront(w, b, a, rel);
    const j = 1.25 * rel / (1 / ma + 1 / mb);
    a.vx -= nx * j / ma;
    a.vy -= ny * j / ma;
    b.vx += nx * j / mb;
    b.vy += ny * j / mb;
    if (rel < 280) return;
    const x = a.x + nx * a.r, y = a.y + ny * a.r, k = (rel - 280) * 0.022;
    w.events.push({ type: 'bump', x, y, v: rel });
    const sa = armour(a, x, y), sb = armour(b, x, y);
    hurt(w, a, k * sa, b, 'choc', x, y);
    hurt(w, b, k * sb, a, 'choc', x, y);
  }

  function stepHazards(w) {
    for (const s of w.saws) {
      const t = (w.time + s.shift) % SAWS.cycle - (SAWS.cycle - SAWS.warn - SAWS.up);
      s.warn = t > 0 && t < SAWS.warn;
      s.h = clamp(s.h + (t >= SAWS.warn ? STEP : -STEP) / 0.15, 0, 1);
      s.tick = (s.tick || 0) - STEP;
      if (s.h < 0.5) continue;
      for (const b of w.bots) {
        const d = Math.hypot(b.x - s.x, b.y - s.y);
        if (b.z > 24 || d > SAWS.r + b.r * 0.8 || s.tick > 0) continue;
        s.tick = 0.12;
        b.vx += ((b.x - s.x) / (d || 1)) * 75;
        b.vy += ((b.y - s.y) / (d || 1)) * 75;
        hurt(w, b, SAWS.dps * 0.12, null, 'sol', s.x, s.y);
      }
    }
    for (const h of w.hammers) {
      h.cool = Math.max(0, h.cool - STEP);
      const under = w.bots.filter((b) => b.z < 30 && Math.hypot(b.x - h.x, b.y - h.y) < HAMMERS.zone);
      if (h.t > 0) {
        h.t += STEP;
        if (h.t < HAMMERS.windup) continue;
        h.t = 0;
        h.cool = HAMMERS.cool;
        w.events.push({ type: 'slam', x: h.x, y: h.y });
        for (const b of under) {
          b.stun = 0.4;
          const a = Math.atan2(MID - b.y, MID - b.x);
          b.vx += Math.cos(a) * 260;
          b.vy += Math.sin(a) * 260;
          hurt(w, b, HAMMERS.dmg, null, 'pilon', h.x, h.y);
        }
      } else if (under.length && h.cool === 0) h.t = STEP;
    }
  }

  // --- Pilote automatique ------------------------------------------------------

  function pilot(w, b, f) {
    const ai = b.ai, i = b.input, c = ROBOTS[b.type], g = WEAPONS[c.weapon], lv = w.level;
    const dx = f.x - b.x, dy = f.y - b.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
    ai.t -= STEP;
    if (ai.t <= 0) {
      ai.t = 0.35 + w.rng() * 0.5;
      ai.wob = (w.rng() - 0.5) * 2 * lv.wobble;
      if (w.rng() < 0.3) ai.flank *= -1;
      ai.wary = w.rng() < 0.45;
    }
    const armed = g.range ? b.fuel > 0.4 || b.firing : g.spins ? (g.dps || b.spin > 0.7) : b.cool < 0.25;
    const fg = WEAPONS[ROBOTS[f.type].weapon];
    const menace = fg.spins && !fg.dps && f.spin > 0.5 && fighting(f) && (fg.around || Math.cos(turnTo(Math.atan2(-dy, -dx), f.a)) > 0.7);
    let mx = nx, my = ny;
    if (b.hold > 0) {
      // Traîne sa prise vers le pilon le plus proche.
      const h = w.hammers.reduce((p, q) => (Math.hypot(p.x - f.x, p.y - f.y) < Math.hypot(q.x - f.x, q.y - f.y) ? p : q));
      mx = h.x - b.x;
      my = h.y - b.y;
    } else if (!armed) {
      mx = -nx * (d < 260 ? 1 : 0) + (MID - b.x) / 500;
      my = -ny * (d < 260 ? 1 : 0) + (MID - b.y) / 500;
    } else if (menace && ai.wary && d > 90) {
      // Contourne une arme lancée au lieu de foncer dedans.
      mx = nx * 0.6 - ny * 0.9 * ai.flank;
      my = ny * 0.6 + nx * 0.9 * ai.flank;
    }
    if (g.range && armed && d < 125) { mx = -ny * ai.flank * 0.7; my = nx * ai.flank * 0.7; }
    if (MOVES[b.build.move].strafe && armed && d < 170 && !g.spins) { mx -= ny * ai.flank * 0.5; my += nx * ai.flank * 0.5; }
    const away = (x, y, r) => {
      const ex = b.x - x, ey = b.y - y, e = Math.hypot(ex, ey) || 1;
      if (e < r) { mx += (ex / e) * 1.6 * (1 - e / r + 0.3); my += (ey / e) * 1.6 * (1 - e / r + 0.3); }
    };
    for (const s of w.saws) if (s.warn || s.h > 0) away(s.x, s.y, 105);
    if (b.hold <= 0) for (const h of w.hammers) away(h.x, h.y, 135);
    for (const o of w.mines) if (o.side !== b.side) away(o.x, o.y, 90);
    if (b.x < 100) mx += 0.8;
    if (b.x > SIZE - 100) mx -= 0.8;
    const m = Math.hypot(mx, my) || 1, cos = Math.cos(ai.wob), sin = Math.sin(ai.wob);
    i.mx = (mx * cos - my * sin) / Math.max(1, m);
    i.my = (mx * sin + my * cos) / Math.max(1, m);

    const inReach = touches(b, f, 4);
    ai.ready = inReach ? ai.ready + STEP : 0;
    i.fire = g.range ? scorched(b, f, g) && ((ai.lit = (ai.lit || 0) + STEP) > lv.react) : g.spins ? !g.dps || d < 260 : b.hold > 0 || (inReach && ai.ready > lv.react);
    const lined = Math.abs(turnTo(Math.atan2(dy, dx), b.a)) < 0.25;
    if (g.range && !scorched(b, f, g)) ai.lit = 0;
    const tool = b.build.tool, dice = w.rng();
    i.boost = tool === 'turbo' ? armed && !menace && lined && d > 130 && d < 330 && dice < 0.03
      : tool === 'grappin' ? armed && lined && d > 170 && d < 400 && dice < 0.04
        : tool === 'saut' ? (d > 90 && d < 190 && lined && dice < 0.04) || (menace && d < 170 && dice < 0.08)
          : tool === 'bouclier' ? d < 115 && (b.flash > 0 || menace) && dice < 0.15
            : tool === 'soin' ? b.hp < b.maxHp - TOOLS.soin.heal && dice < 0.02
              : d < 190 && dice < 0.015;
  }

  // Avance le combat d'un pas fixe. L'appelant vide w.events après lecture.
  function step(w) {
    w.time += STEP;
    const [a, b] = w.bots;
    if (w.over) for (const r of w.bots) r.input = { mx: 0, my: 0, fire: false, boost: false };
    else {
      w.left = Math.max(0, w.left - STEP);
      if (!a.human) pilot(w, a, b);
      if (!b.human) pilot(w, b, a);
    }
    drive(w, a, b);
    drive(w, b, a);
    // Ordre alterné : aucun des deux camps ne frappe toujours en premier.
    const order = Math.round(w.time / STEP) % 2 ? [a, b] : [b, a];
    if (!w.over) for (const r of order) stepWeapon(w, r, other(w, r));
    else for (const r of w.bots) { r.spin = Math.max(0, r.spin - STEP / 2); if (r.hold > 0) release(r, other(w, r)); }
    for (const r of w.bots) move(w, r);
    bump(w);
    carry(w, a, b);
    carry(w, b, a);
    stepMines(w);
    for (const r of w.bots) {
      r.tick -= STEP;
      if (r.burn > 0 && r.tick <= 0) { r.tick = 0.25; hurt(w, r, WEAPONS.flamme.burn * 0.25, other(w, r), 'flamme'); }
    }
    stepHazards(w);
    if (!w.over && !w.ghost && w.left === 0) {
      const ka = a.hp / a.maxHp, kb = b.hp / b.maxHp;
      end(w, Math.abs(ka - kb) < 0.005 ? null : ka > kb ? a : b, 'juges');
    }
  }

  const Sim = { SIZE, STEP, TIME, ROBOTS, WEAPONS, LEVELS, SAWS, HAMMERS, SCREWS, MOVES, FRONTS, GUARDS, TOOLS, PARTS, fit, stats, create, step, hurt, touches };
  root.Sim = Sim;
  if (typeof module !== 'undefined') module.exports = Sim;
})(globalThis);
