// Dessin de l'arène sur un canvas 2D. Lit l'état de Sim, ne le modifie jamais.
(function (root) {
  'use strict';
  const { SIZE, WEAPONS } = root.Sim;
  const TAU = Math.PI * 2;
  const INK = '#1f1b20';
  const TINTS = [['#3d8f8b', '#2a6664'], ['#d9a02b', '#9c701a'], ['#5b77a8', '#3f547a'], ['#c65f3a', '#8b3f24']];
  const LIFT = 20; // hauteur apparente des conteneurs
  const calm = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  function box(c, x, y, w, h, r, fill, stroke) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }

  function disc(c, x, y, r, fill, stroke) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }

  function gun(c, kind) {
    c.lineWidth = 2.5;
    const steel = '#6d6a70', dark = '#3a373d';
    if (kind === 'canon') box(c, 8, -5, 27, 10, 3, steel, INK);
    if (kind === 'mitraille') for (const y of [-8, -2.5, 3]) box(c, 8, y, 30, 5, 2, y === -2.5 ? steel : dark, INK);
    if (kind === 'pompe') { box(c, 8, -8, 20, 16, 3, dark, INK); box(c, 24, -11, 8, 22, 3, steel, INK); }
    if (kind === 'rail') { box(c, 6, -8, 42, 5, 1, steel, INK); box(c, 6, 3, 42, 5, 1, steel, INK); box(c, 12, -3, 32, 6, 1, '#7de3f4'); }
    if (kind === 'roquette') { box(c, 2, -12, 30, 24, 5, '#5f7350', INK); disc(c, 31, -5, 4, '#e4402b', INK); disc(c, 31, 6, 4, '#e4402b', INK); }
  }

  // Robot centré sur (0,0). La lumière vient d'en haut à gauche.
  function robot(c, r, roll) {
    const R = r.radius, col = r.flash > 0 ? '#ffffff' : r.color;
    const hi = shade(col === '#ffffff' ? '#ffffff' : col, 0.3), lo = shade(col, -0.35);
    c.lineJoin = 'round';
    c.save();
    c.translate(5, 8);
    c.rotate(r.body);
    box(c, -R * 1.08, -R * 1.02, R * 2.16, R * 2.04, R * 0.4, 'rgba(31,27,32,.32)');
    c.restore();

    c.save();
    c.rotate(r.body);
    c.lineWidth = 3;
    if (r.type === 'frelon') {
      for (const x of [-0.72, 0.62]) for (const y of [-0.92, 0.92]) box(c, R * x - 8, R * y - 5, 16, 10, 4, '#3a373d', INK);
      c.beginPath();
      c.moveTo(R * 1.15, 0);
      c.quadraticCurveTo(R * 0.4, -R * 0.95, -R * 0.9, -R * 0.6);
      c.quadraticCurveTo(-R * 0.6, 0, -R * 0.9, R * 0.6);
      c.quadraticCurveTo(R * 0.4, R * 0.95, R * 1.15, 0);
      c.fillStyle = col;
      c.fill();
      c.strokeStyle = INK;
      c.stroke();
      box(c, -R * 0.62, -R * 0.5, 5, R, 2, INK);
      box(c, -R * 0.25, -R * 0.62, 5, R * 1.24, 2, INK);
    } else {
      const heavy = r.type === 'enclume', th = heavy ? 13 : 11;
      for (const s of [-1, 1]) {
        const y = s * R * 0.84 - th / 2;
        box(c, -R * 1.02, y, R * 2.04, th, 5, '#3a373d', INK);
        c.fillStyle = '#77737b';
        for (let x = 0; x < 6; x++) {
          const p = (((x + roll / 9) % 6) + 6) % 6;
          c.fillRect(-R * 0.95 + p * R * 0.31, y + 3, 3, th - 6);
        }
      }
      box(c, -R * 0.86, -R * 0.72, R * 1.7, R * 1.44, heavy ? 5 : R * 0.45, col, INK);
      box(c, -R * 0.74, -R * 0.6, R * 0.34, R * 1.2, 4, lo);
      if (heavy) {
        box(c, R * 0.84, -R * 0.92, 9, R * 1.84, 3, '#a7a3a9', INK);
        c.fillStyle = INK;
        for (const y of [-0.55, -0.05, 0.45]) c.fillRect(R * 0.84 + 1, R * y, 7, 5);
      } else {
        c.fillStyle = hi;
        for (const y of [-0.5, 0.5]) { c.beginPath(); c.arc(R * 0.62, R * y, 3, 0, TAU); c.fill(); }
      }
    }
    c.restore();

    c.save();
    c.rotate(r.aim);
    const kick = r.alive === false ? 0 : Math.max(0, r.cool || 0) / WEAPONS[r.weapon].rate;
    c.save();
    c.translate(-6 * Math.min(1, kick) ** 3, 0);
    gun(c, r.weapon);
    c.restore();
    const T = R * 0.6;
    c.lineWidth = 3;
    disc(c, 0, 0, T, col, INK);
    c.save();
    c.beginPath();
    c.arc(0, 0, T - 1.5, 0, TAU);
    c.clip();
    c.rotate(-r.aim);
    disc(c, -T * 0.25, -T * 0.3, T * 0.8, hi);
    c.restore();
    c.lineWidth = 2;
    for (const s of [-1, 1]) {
      disc(c, T * 0.42, s * T * 0.46, T * 0.36, '#fffdf5', INK);
      disc(c, T * 0.56, s * T * 0.46, T * 0.16, INK);
    }
    c.restore();
  }

  function icon(c, kind) {
    c.lineWidth = 3;
    if (kind === 'soin') {
      box(c, -16, -16, 32, 32, 7, '#fffdf5', INK);
      c.fillStyle = '#e4402b';
      c.fillRect(-4, -10, 8, 20);
      c.fillRect(-10, -4, 20, 8);
    } else if (kind === 'bouclier') {
      c.beginPath();
      c.moveTo(0, -18);
      c.quadraticCurveTo(9, -12, 16, -12);
      c.quadraticCurveTo(17, 9, 0, 18);
      c.quadraticCurveTo(-17, 9, -16, -12);
      c.quadraticCurveTo(-9, -12, 0, -18);
      c.fillStyle = '#4fb4e6';
      c.fill();
      c.strokeStyle = INK;
      c.stroke();
    } else {
      box(c, -21, -16, 42, 32, 6, '#f2c230', INK);
      c.save();
      c.translate(-17, 0);
      c.scale(0.78, 0.78);
      gun(c, kind);
      c.restore();
    }
  }

  function create(canvas) {
    const c = canvas.getContext('2d');
    // Sol peint une fois ; traces de chenilles et brûlures s'y accumulent.
    const floor = document.createElement('canvas');
    floor.width = floor.height = SIZE;
    const f = floor.getContext('2d');
    const cam = { x: SIZE / 2, y: SIZE / 2, scale: 1, shake: 0 };
    let parts = [], w = null, W = 1, H = 1, dpr = 1;
    const rolls = new Map();

    function resize() {
      dpr = Math.min(root.devicePixelRatio || 1, 2);
      const b = canvas.getBoundingClientRect();
      W = Math.max(1, b.width);
      H = Math.max(1, b.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      cam.scale = Math.max(0.42, Math.min(1.25, Math.sqrt(W * H) / 900));
    }

    function reset(world) {
      w = world;
      parts = [];
      rolls.clear();
      f.fillStyle = '#b7b2ac';
      f.fillRect(0, 0, SIZE, SIZE);
      const T = 200;
      for (let y = 0; y < SIZE; y += T) for (let x = 0; x < SIZE; x += T) {
        f.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,30,45'},${Math.random() * 0.07})`;
        f.fillRect(x, y, T, T);
        f.strokeStyle = 'rgba(40,32,42,.2)';
        f.lineWidth = 3;
        f.strokeRect(x, y, T, T);
      }
      const m = SIZE / 2;
      f.strokeStyle = 'rgba(255,253,245,.6)';
      f.lineWidth = 16;
      for (const r of [190, 720]) { f.beginPath(); f.arc(m, m, r, 0, TAU); f.stroke(); }
      f.beginPath();
      f.moveTo(m, 0); f.lineTo(m, m - 190); f.moveTo(m, m + 190); f.lineTo(m, SIZE);
      f.stroke();
      f.save();
      f.translate(m, m);
      f.fillStyle = 'rgba(255,253,245,.6)';
      f.font = '150px "Bowlby One", Impact, sans-serif';
      f.textAlign = 'center';
      f.textBaseline = 'middle';
      f.fillText('BR', 0, 8);
      f.restore();
      // Bande de sécurité le long des murs.
      f.save();
      f.beginPath();
      f.rect(0, 0, SIZE, SIZE);
      f.rect(34, 34, SIZE - 68, SIZE - 68);
      f.clip('evenodd');
      f.fillStyle = '#f2c230';
      f.fillRect(0, 0, SIZE, SIZE);
      f.strokeStyle = INK;
      f.lineWidth = 24;
      f.beginPath();
      for (let i = -SIZE; i < SIZE; i += 70) { f.moveTo(i, 0); f.lineTo(i + SIZE, SIZE); }
      f.stroke();
      f.restore();
    }

    function burst(x, y, n, o) {
      for (let i = 0; i < n; i++) {
        const a = o.a === undefined ? Math.random() * TAU : o.a + (Math.random() - 0.5) * 1.6;
        const v = o.v * (0.3 + Math.random() * 0.7);
        parts.push({ kind: o.kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: o.life * (0.6 + Math.random() * 0.4), size: o.size * (0.5 + Math.random() * 0.7), color: o.color, a });
      }
    }

    function shake(x, y, k) {
      if (!calm.matches) cam.shake = Math.min(16, cam.shake + k * Math.max(0, 1 - Math.hypot(x - cam.x, y - cam.y) / 700));
    }

    function event(e) {
      const { x, y } = e;
      if (e.type === 'shot') {
        parts.push({ kind: 'flash', x, y, vx: 0, vy: 0, t: 0, life: 0.06, size: e.weapon === 'mitraille' ? 13 : 20, a: e.a });
        if (e.weapon === 'rail') parts.push({ kind: 'ring', x, y, vx: 0, vy: 0, t: 0, life: 0.2, size: 34, color: '#7de3f4' });
      } else if (e.type === 'spark') burst(x, y, 5, { kind: 'chip', a: e.a, v: 260, life: 0.25, size: 4, color: '#fff1b8' });
      else if (e.type === 'hit') {
        burst(x, y, 5, { kind: 'chip', v: 260, life: 0.3, size: 5, color: e.shield ? '#4fb4e6' : '#f2c230' });
        if (e.src && e.src.isPlayer && e.target !== e.src) parts.push({ kind: 'text', text: Math.round(e.amount), x: x + (Math.random() - 0.5) * 30, y: y - 34, vx: 0, vy: -60, t: 0, life: 0.6, size: e.amount > 25 ? 28 : 20 });
        if (e.target.isPlayer) shake(x, y, Math.min(7, e.amount * 0.3));
      } else if (e.type === 'dash') burst(x, y, 8, { kind: 'smoke', v: 70, life: 0.45, size: 14, color: '#efeae2' });
      else if (e.type === 'pickup') parts.push({ kind: 'ring', x, y, vx: 0, vy: 0, t: 0, life: 0.3, size: 56, color: '#fffdf5' });
      else if (e.type === 'boom' || e.type === 'death') {
        const R = e.r || 95;
        parts.push({ kind: 'blast', x, y, vx: 0, vy: 0, t: 0, life: 0.28, size: R });
        burst(x, y, 12, { kind: 'smoke', v: 150, life: 0.9, size: 26, color: '#5b555c' });
        burst(x, y, 12, { kind: 'chip', v: 520, life: 0.5, size: 8, color: e.robot ? e.robot.color : '#f28a2e' });
        shake(x, y, 11);
        const g = f.createRadialGradient(x, y, 0, x, y, R * 0.75);
        g.addColorStop(0, 'rgba(31,27,32,.5)');
        g.addColorStop(1, 'rgba(31,27,32,0)');
        f.fillStyle = g;
        f.fillRect(x - R, y - R, R * 2, R * 2);
        if (e.robot) for (let i = 0; i < 7; i++) {
          f.save();
          f.translate(x + (Math.random() - 0.5) * 90, y + (Math.random() - 0.5) * 90);
          f.rotate(Math.random() * TAU);
          f.lineWidth = 2;
          box(f, -7, -4, 8 + Math.random() * 10, 8, 2, i % 2 ? e.robot.color : '#6d6a70', INK);
          f.restore();
        }
      }
    }

    function treads(r) {
      const d = Math.hypot(r.x - r.px, r.y - r.py);
      const fwd = Math.cos(Math.atan2(r.y - r.py, r.x - r.px) - r.body) >= 0 ? 1 : -1;
      const old = rolls.get(r.id) || 0, now = old + d * fwd;
      rolls.set(r.id, now);
      if (Math.floor(old / 12) === Math.floor(now / 12)) return;
      f.save();
      f.translate(r.x, r.y);
      f.rotate(r.body);
      f.fillStyle = r.dashT > 0 ? 'rgba(31,27,32,.3)' : 'rgba(31,27,32,.07)';
      for (const s of [-1, 1]) f.fillRect(-4, s * r.radius * 0.84 - 5, 7, 10);
      f.restore();
    }

    function particles(dt) {
      parts = parts.filter((p) => (p.t += dt) < p.life);
      if (parts.length > 500) parts.splice(0, parts.length - 500);
      for (const p of parts) {
        const k = p.t / p.life;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 3 * dt;
        p.vy *= 1 - 3 * dt;
        c.globalAlpha = 1 - k;
        if (p.kind === 'smoke') { c.globalAlpha = (1 - k) * 0.5; disc(c, p.x, p.y, p.size * (0.6 + k), p.color); }
        else if (p.kind === 'chip') {
          c.save();
          c.translate(p.x, p.y);
          c.rotate(p.a + k * 5);
          c.fillStyle = p.color;
          c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          c.restore();
        } else if (p.kind === 'flash') {
          disc(c, p.x, p.y, p.size * 0.7, '#f28a2e');
          disc(c, p.x, p.y, p.size * 0.42, '#fff6cf');
        } else if (p.kind === 'ring') { c.lineWidth = 5 * (1 - k); disc(c, p.x, p.y, p.size * (0.3 + k * 0.7), null, p.color); }
        else if (p.kind === 'blast') {
          disc(c, p.x, p.y, p.size * (0.5 + k * 0.5), '#f28a2e');
          disc(c, p.x, p.y, p.size * (0.4 + k * 0.3), '#ffe28a');
        } else {
          c.font = `${p.size}px "Bowlby One", Impact, sans-serif`;
          c.textAlign = 'center';
          c.lineWidth = 5;
          c.lineJoin = 'round';
          c.strokeStyle = INK;
          c.fillStyle = '#fffdf5';
          c.strokeText(p.text, p.x, p.y);
          c.fillText(p.text, p.x, p.y);
        }
      }
      c.globalAlpha = 1;
    }

    function container(o) {
      const [top, side] = TINTS[o.tint];
      c.fillStyle = side;
      c.fillRect(o.x, o.y + o.h - LIFT, o.w, LIFT);
      c.fillStyle = top;
      c.fillRect(o.x, o.y - LIFT, o.w, o.h);
      c.fillStyle = 'rgba(255,255,255,.16)';
      const wide = o.w > o.h;
      for (let i = 14; i < (wide ? o.w : o.h) - 10; i += 20) {
        if (wide) c.fillRect(o.x + i, o.y - LIFT + 8, 7, o.h - 16);
        else c.fillRect(o.x + 8, o.y - LIFT + i, o.w - 16, 7);
      }
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.strokeRect(o.x, o.y - LIFT, o.w, o.h);
      c.strokeRect(o.x, o.y + o.h - LIFT, o.w, LIFT);
    }

    // Garde la vue dans l'arène ; la marge du haut laisse la place aux compteurs.
    function hold(v, half, before, after) {
      const lo = half - before, hi = SIZE - half + after;
      return lo > hi ? SIZE / 2 : Math.max(lo, Math.min(hi, v));
    }

    // alpha : avancement entre deux pas de simulation, pour un mouvement fluide.
    // area : partie de l'écran que le menu laisse visible.
    function draw(focus, alpha, dt, area = { x: 0, y: 0, w: W, h: H }) {
      const s = cam.scale, midX = area.x + area.w / 2, midY = area.y + area.h / 2;
      const at = (r) => ({ x: r.px + (r.x - r.px) * alpha, y: r.py + (r.y - r.py) * alpha });
      if (focus) {
        const p = at(focus);
        p.x = hold(p.x, area.w / 2 / s, 90, 90);
        p.y = hold(p.y, area.h / 2 / s, 180, 110);
        const k = 1 - Math.exp(-(focus.isPlayer ? 14 : 4) * dt);
        cam.x += (p.x - cam.x) * k;
        cam.y += (p.y - cam.y) * k;
      }
      cam.shake *= Math.exp(-9 * dt);
      const ox = (Math.random() - 0.5) * cam.shake, oy = (Math.random() - 0.5) * cam.shake;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#2b262c';
      c.fillRect(0, 0, W, H);
      c.setTransform(dpr * s, 0, 0, dpr * s, dpr * (midX + ox - cam.x * s), dpr * (midY + oy - cam.y * s));
      const hw = area.w / 2 / s + 90, hh = area.h / 2 / s + 90;
      const shown = (x, y) => Math.abs(x - cam.x) < hw && Math.abs(y - cam.y) < hh;
      c.drawImage(floor, 0, 0);

      const z = w.zone;
      if (z.nr > 0) {
        c.setLineDash([26, 18]);
        c.lineWidth = 5;
        disc(c, z.nx, z.ny, z.nr, null, 'rgba(255,253,245,.9)');
        c.setLineDash([]);
      }
      for (const o of w.obstacles) { c.fillStyle = 'rgba(31,27,32,.28)'; c.fillRect(o.x + 12, o.y + 12, o.w, o.h); }
      for (const p of w.pickups) if (shown(p.x, p.y)) {
        c.save();
        disc(c, p.x + 3, p.y + 9, 17, 'rgba(31,27,32,.25)');
        c.translate(p.x, p.y + (calm.matches ? 0 : Math.sin(w.time * 3 + p.id) * 3));
        icon(c, p.kind);
        c.restore();
      }
      for (const r of w.robots) if (r.alive) {
        treads(r);
        const p = at(r);
        if (!shown(p.x, p.y)) continue;
        c.save();
        c.translate(p.x, p.y);
        if (r.isPlayer) { c.lineWidth = 4; disc(c, 0, 0, r.radius + 13, null, 'rgba(255,253,245,.75)'); }
        robot(c, r, rolls.get(r.id) || 0);
        if (r.shield > 0) { c.lineWidth = 3; disc(c, 0, 0, r.radius + 9, 'rgba(79,180,230,.2)', '#4fb4e6'); }
        c.restore();
      }
      for (const b of w.bullets) {
        const p = at(b);
        if (!shown(p.x, p.y)) continue;
        const len = { rail: 90, roquette: 20, mitraille: 18, pompe: 14, canon: 16 }[b.weapon];
        c.lineCap = 'round';
        for (const [col, lw] of [[INK, b.weapon === 'roquette' ? 13 : 9], [{ rail: '#7de3f4', roquette: '#e4402b' }[b.weapon] || '#ffe28a', b.weapon === 'roquette' ? 8 : 4.5]]) {
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(p.x - Math.cos(b.a) * len, p.y - Math.sin(b.a) * len);
          c.stroke();
        }
        if (b.weapon === 'roquette' && Math.random() < 0.5) burst(b.x, b.y, 1, { kind: 'smoke', v: 20, life: 0.5, size: 9, color: '#efeae2' });
      }
      w.obstacles.forEach(container);
      particles(dt);

      c.save();
      c.beginPath();
      c.rect(0, 0, SIZE, SIZE);
      c.clip();
      c.beginPath();
      c.rect(0, 0, SIZE, SIZE);
      c.arc(z.x, z.y, Math.max(0, z.r), 0, TAU);
      c.fillStyle = 'rgba(216,52,36,.4)';
      c.fill('evenodd');
      if (z.r > 1) { c.lineWidth = 9; disc(c, z.x, z.y, z.r, null, '#d83424'); }
      c.restore();

      c.textAlign = 'center';
      c.font = '600 17px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
      for (const r of w.robots) if (r.alive && !r.isPlayer) {
        const p = at(r), y = p.y - r.radius - 24;
        if (!shown(p.x, y)) continue;
        box(c, p.x - 26, y, 52, 8, 3, INK);
        c.fillStyle = r.hp / r.maxHp > 0.4 ? '#fffdf5' : '#ff7a62';
        c.fillRect(p.x - 24, y + 2, 48 * (r.hp / r.maxHp), 4);
        c.fillStyle = INK;
        c.fillText(r.name, p.x, y - 6);
      }
    }

    function minimap(cv) {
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
      if (z.nr > 0) disc(m, z.nx * k, z.ny * k, z.nr * k, null, '#fffdf5');
      const p = w.player;
      if (p && p.alive) { m.lineWidth = 4; disc(m, p.x * k, p.y * k, 9, p.color, INK); }
    }

    const toWorld = (x, y) => ({ x: cam.x + (x - W / 2) / cam.scale, y: cam.y + (y - H / 2) / cam.scale });
    return { cam, resize, reset, event, draw, minimap, toWorld };
  }

  function portrait(cv, type, color) {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    c.save();
    c.translate(cv.width / 2, cv.height / 2);
    c.scale(cv.width / 100, cv.width / 100);
    robot(c, { type, color, radius: root.Sim.CHASSIS[type].radius, body: -0.5, aim: -0.35, weapon: 'canon', cool: 0, flash: 0 }, 0);
    c.restore();
  }

  root.Render = { create, portrait };
})(globalThis);
