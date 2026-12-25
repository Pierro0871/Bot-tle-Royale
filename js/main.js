// Boucle de jeu, commandes et interface.
(function () {
  'use strict';
  const { CHASSIS, LEVELS, WEAPONS, PHASES, PLAYER_COLOR, STEP } = Sim;
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const cv = $('game');
  let view;
  try { view = Render.create($('game')); } catch {
    $('pitch').textContent = 'Ce navigateur ne peut pas afficher la 3D (WebGL). Essaie un autre navigateur ou active l’accélération graphique.';
    $('setup').hidden = true;
    return;
  }
  const LABELS = { zone: 'la zone', percussion: 'percussion' };

  // Le stockage peut être indisponible (navigation privée, iframe) : le jeu marche sans.
  const save = { type: 'boulon', level: 'normal', muted: false, wins: 0, games: 0, kills: 0 };
  try { Object.assign(save, JSON.parse(localStorage.getItem('bot-tle-royale') || '{}')); } catch { /* valeurs par défaut */ }
  if (!CHASSIS[save.type]) save.type = 'boulon';
  if (!LEVELS[save.level]) save.level = 'normal';
  const store = () => { try { localStorage.setItem('bot-tle-royale', JSON.stringify(save)); } catch { /* sans sauvegarde */ } };

  let world, acc = 0, last = 0, mapT = 0, endT = 0, over = false, focus = null;
  let look = 0, hero = null, cut = true; // direction de visée ; robot du menu ; caméra à placer sans glissement
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false };
  let stick = null, drag = null; // pouce gauche : déplacement ; pouce droit : visée
  let wantDash = false;

  const screen = (s) => { body.dataset.screen = s; };
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);

  function load(opts) {
    world = Sim.create({ seed: newSeed(), ...opts });
    acc = 0;
    over = false;
    endT = 0;
    focus = world.player || hero;
    if (world.player) look = world.player.aim;
    cut = true;
    if (!world.player) {
      // La démo tourne autour du podium du menu : on dégage le centre.
      const m = Sim.SIZE / 2;
      world.obstacles = world.obstacles.filter((o) => Math.hypot(o.x + o.w / 2 - m, o.y + o.h / 2 - m) > 420);
      world.obstacles.push({ x: m - 60, y: m - 60, w: 120, h: 120, hidden: true });
      world.pickups = world.pickups.filter((p) => Math.hypot(p.x - m, p.y - m) > 260);
    }
    view.reset(world);
    view.cam.shake = 0;
    $('feed').textContent = '';
    body.classList.remove('watching');
  }

  function clearInput() {
    keys.clear();
    mouse.down = wantDash = false;
    stick = drag = null;
    $('stick').classList.remove('on');
  }

  function start() {
    Sound.unlock();
    clearInput();
    hero = null;
    load({ bots: 11, player: save.type, level: save.level });
    screen('play');
    document.activeElement.blur();
    lock();
  }

  // Capture la souris pour viser sans buter sur le bord de l'écran.
  // Si le navigateur refuse, la visée suit l'écart du curseur au centre.
  function lock() {
    if (body.classList.contains('touch') || !cv.requestPointerLock) return;
    try { Promise.resolve(cv.requestPointerLock()).catch(() => {}); } catch { /* visée de secours */ }
  }
  const locked = () => document.pointerLockElement === cv;
  const unlock = () => { if (locked()) document.exitPointerLock(); };

  function pose() {
    const m = Sim.SIZE / 2, c = CHASSIS[save.type];
    hero = { hero: true, id: 0, type: save.type, color: PLAYER_COLOR, x: m, y: m, px: m, py: m, vx: 0, vy: 0, aim: 0, body: 0, radius: c.radius, weapon: 'canon', cool: 0, flash: 0, dashT: 0, shield: 0 };
    focus = hero;
  }

  function menu() {
    unlock();
    pose();
    load({ bots: 12 });
    const b = save.games ? `${save.wins} victoire${save.wins > 1 ? 's' : ''} en ${save.games} partie${save.games > 1 ? 's' : ''}. Record : ${save.kills} détruit${save.kills > 1 ? 's' : ''}.` : '';
    $('best').textContent = b;
    screen('menu');
  }

  function pause(on) {
    if (on && body.dataset.screen === 'play') {
      clearInput();
      screen('pause');
      unlock();
      $('resume').focus();
    } else if (!on && body.dataset.screen === 'pause') {
      screen('play');
      document.activeElement.blur();
      if (!over) lock();
    }
  }

  function finish() {
    over = true;
    const p = world.player, won = p.place === 1;
    save.games++;
    if (won) save.wins++;
    save.kills = Math.max(save.kills, p.kills);
    store();
    $('rtitle').textContent = won ? 'Dernier debout !' : `${p.place}e sur ${world.robots.length}`;
    $('rtext').textContent = won ? 'L’arène est à toi.' : p.killer ? `Mis en pièces par ${p.killer.name}.` : 'Rongé par la zone rouge.';
    const stats = [['Détruits', p.kills], ['Dégâts', Math.round(p.dealt)], ['Survie', `${Math.round(world.time)} s`]];
    $('rstats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('watch').hidden = won || !!world.winner;
    clearInput();
    screen('result');
    unlock();
    $('again').focus();
  }

  function feed(e) {
    const li = document.createElement('li');
    const how = LABELS[e.cause] || WEAPONS[e.cause].name.toLowerCase();
    const k = e.killer, r = e.robot;
    const what = r.isPlayer ? (k ? `${k.name} te détruit` : 'Tu es éliminé') : !k ? `${r.name} éliminé` : k.isPlayer ? `Tu détruis ${r.name}` : `${k.name} détruit ${r.name}`;
    li.textContent = `${what} (${how})`;
    if (e.robot.isPlayer || (e.killer && e.killer.isPlayer)) li.className = 'me';
    $('feed').prepend(li);
    while ($('feed').children.length > 4) $('feed').lastChild.remove();
    setTimeout(() => li.remove(), 6000);
  }

  // Premier obstacle ou robot dans l'axe de tir.
  function aimed(p, max) {
    const dx = Math.cos(look) * max, dy = Math.sin(look) * max;
    let t = 1, foe = null;
    for (const o of world.obstacles) t = Math.min(t, Sim.segRect(p.x, p.y, dx, dy, o, 0));
    for (const r of world.robots) {
      if (!r.alive || r === p) continue;
      const k = Sim.segCircle(p.x, p.y, dx, dy, r.x, r.y, r.radius + 3);
      if (k < t) { t = k; foe = r; }
    }
    return { d: t * max, foe };
  }

  function readInput() {
    const p = world.player;
    if (!p || !p.alive || body.dataset.screen !== 'play') return;
    const i = p.input, on = (...k) => k.some((c) => keys.has(c));
    let side = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), ahead = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    if (stick) { side = stick.dx; ahead = -stick.dy; }
    // Déplacement par rapport à la caméra.
    const c = Math.cos(look), s = Math.sin(look);
    i.mx = c * ahead - s * side;
    i.my = s * ahead + c * side;
    i.aim = look;
    // Au doigt, le robot tire seul dès qu'une cible est dans le viseur.
    i.fire = body.classList.contains('touch') ? !!aimed(p, WEAPONS[p.weapon].range).foe : mouse.down;
    i.dash = wantDash;
    wantDash = false;
  }

  function hud(dt) {
    const p = world.player, z = world.zone;
    if (!p) return;
    const text = (id, v) => { if ($(id).textContent !== String(v)) $(id).textContent = v; };
    text('alive', Sim.aliveCount(world));
    text('kills', p.kills);
    const out = p.alive && Math.hypot(p.x - z.x, p.y - z.y) > z.r;
    text('zone', out ? 'Hors zone, rentre vite !' : z.phase >= PHASES.length ? 'Zone fermée' : z.shrinking ? 'La zone se resserre' : `Zone stable : ${Math.ceil(z.t)} s`);
    body.classList.toggle('burn', out);
    $('zone').classList.toggle('hot', out || z.shrinking);
    $('hp').style.width = `${(p.hp / p.maxHp) * 100}%`;
    $('shield').style.width = `${(p.shield / p.maxHp) * 100}%`;
    text('hptext', p.shield >= 1 ? `${Math.ceil(p.hp)} + ${Math.ceil(p.shield)}` : Math.ceil(p.hp));
    text('weapon', WEAPONS[p.weapon].name);
    text('ammo', p.ammo === Infinity ? '' : `× ${p.ammo}`);
    $('dash').firstElementChild.style.width = `${(1 - p.dashCd / CHASSIS[p.type].dash) * 100}%`;
    $('dash').classList.toggle('ready', p.dashCd === 0);
    $('touchdash').disabled = p.dashCd > 0;
    mapT -= dt;
    if (mapT <= 0) { mapT = 0.1; view.minimap($('map'), look); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (body.dataset.screen === 'pause') return;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      if (!world.winner || endT < 1.6) {
        readInput();
        Sim.step(world);
      }
      for (const e of world.events) {
        view.event(e);
        if (world.player) Sound.event(e, view.cam);
        if (e.type === 'death' && world.player) feed(e);
      }
      world.events.length = 0;
    }
    if (!focus.hero && !focus.alive) {
      const k = focus.killer;
      focus = k && k.alive ? k : world.robots.find((r) => r.alive);
    }
    const p = world.player;
    if (world.winner || (p && !p.alive && !over)) endT += dt;
    const shown = body.dataset.screen;
    if (p && p.alive && shown === 'play' && !locked() && !body.classList.contains('touch') && mouse.seen) {
      const off = (mouse.x / innerWidth - 0.5) * 2;
      look += Math.sign(off) * Math.max(0, Math.abs(off) - 0.12) ** 1.4 * 4.2 * dt;
    }
    if (hero) hero.aim = hero.body = Math.sin(now / 1500) * 0.16;
    // Menu et résultat : le robot est cadré dans la place laissée libre.
    let area;
    const card = shown === 'menu' ? $('menu') : shown === 'result' ? $('result') : null;
    if (card) {
      const m = card.getBoundingClientRect();
      if (innerWidth <= 640) area = { x: 0, y: 0, w: innerWidth, h: Math.max(80, m.top) };
      else if (shown === 'menu') area = { x: m.right, y: 0, w: innerWidth - m.right, h: innerHeight };
      else area = { x: 0, y: 0, w: m.left, h: innerHeight };
    }
    view.draw({
      focus, hero, area, dt, cut, alpha: acc / STEP,
      yaw: hero ? 0 : focus === p && p.alive ? look : focus.aim,
      shot: card || (cut && !hero) ? 'face' : 'combat',
    });
    cut = false;
    const aiming = p && p.alive && shown === 'play';
    $('cross').hidden = !aiming;
    if (aiming) {
      const a = aimed(p, WEAPONS[p.weapon].range), at = view.toScreen(p.x + Math.cos(look) * a.d, p.y + Math.sin(look) * a.d, 43);
      $('cross').style.transform = `translate(${at.x}px,${at.y}px)`;
      $('cross').classList.toggle('foe', !!a.foe);
    }
    hud(dt);
    if (p && !over && endT > 1.3) finish();
    else if (p && over && world.winner && body.classList.contains('watching') && endT > 2.5) {
      body.classList.remove('watching');
      $('rtext').textContent = `${world.winner.name} remporte la partie.`;
      $('watch').hidden = true;
      screen('result');
    } else if (!p && endT > 4) load({ bots: 12 });
  }

  // --- Commandes ---------------------------------------------------------------
  addEventListener('keydown', (e) => {
    const s = body.dataset.screen;
    if (e.code === 'KeyM' && !e.repeat && s !== 'menu') $('mute').click();
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) pause(s === 'play');
    if (s !== 'play') return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) wantDash = true;
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => pause(true));
  document.addEventListener('visibilitychange', () => document.hidden && pause(true));

  const setTouch = (on) => body.classList.toggle('touch', on);
  setTouch(matchMedia('(pointer: coarse)').matches);
  addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch'), true);
  // Échap libère la souris sans que la page reçoive la touche : on met en pause.
  document.addEventListener('pointerlockchange', () => { if (!locked() && !over) pause(true); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (body.dataset.screen !== 'play') return;
    e.preventDefault();
    if (e.pointerType !== 'touch') {
      if (!locked() && !over) lock();
      if (e.button === 0) mouse.down = true;
      if (e.button === 2) wantDash = true;
      return;
    }
    cv.setPointerCapture(e.pointerId);
    if (e.clientX >= innerWidth / 2) {
      if (!drag) drag = { id: e.pointerId, x: e.clientX };
    } else if (!stick) {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      const el = $('stick');
      el.style.left = `${e.clientX}px`;
      el.style.top = `${e.clientY}px`;
      el.firstElementChild.style.transform = '';
      el.classList.add('on');
    }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') {
      if (locked() && body.dataset.screen === 'play') look += e.movementX * 0.0026;
      Object.assign(mouse, { x: e.clientX, y: e.clientY, seen: true });
    } else if (drag && drag.id === e.pointerId) {
      look += (e.clientX - drag.x) * 0.0085;
      drag.x = e.clientX;
    } else if (stick && stick.id === e.pointerId) {
      const dx = (e.clientX - stick.x) / 50, dy = (e.clientY - stick.y) / 50, k = Math.max(1, Math.hypot(dx, dy));
      stick.dx = dx / k;
      stick.dy = dy / k;
      $('stick').firstElementChild.style.transform = `translate(${stick.dx * 50}px,${stick.dy * 50}px)`;
    }
  });
  const release = (e) => {
    if (e.pointerType !== 'touch') mouse.down = false;
    else if (drag && drag.id === e.pointerId) drag = null;
    else if (stick && stick.id === e.pointerId) {
      stick = null;
      $('stick').classList.remove('on');
    }
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  // --- Interface ---------------------------------------------------------------
  const radio = (name, id, inner) => `<label><input type="radio" name="${name}" id="${name}-${id}" value="${id}"${save[name] === id ? ' checked' : ''}><span>${inner}</span></label>`;
  $('bots').insertAdjacentHTML('beforeend', Object.entries(CHASSIS).map(([id, c]) => radio('type', id, `<canvas width="152" height="152"></canvas><b>${c.name}</b><small>${c.desc}</small>`)).join(''));
  $('levels').insertAdjacentHTML('beforeend', Object.entries(LEVELS).map(([id, l]) => radio('level', id, l.name)).join(''));
  Object.keys(CHASSIS).forEach((t) => view.portrait($('type-' + t).nextElementSibling.firstElementChild, t, PLAYER_COLOR));
  $('setup').addEventListener('change', (e) => { save[e.target.name] = e.target.value; store(); pose(); });
  $('setup').addEventListener('submit', (e) => { e.preventDefault(); start(); });

  const showMute = () => { Sound.setMuted(save.muted); $('mute').textContent = save.muted ? 'Activer le son' : 'Couper le son'; };
  $('mute').onclick = () => { save.muted = !save.muted; store(); showMute(); $('mute').blur(); };
  $('pause').onclick = () => pause(true);
  $('resume').onclick = () => pause(false);
  $('quit').onclick = menu;
  $('again').onclick = start;
  $('back').onclick = menu;
  $('watch').onclick = () => { body.classList.add('watching'); screen('play'); $('watch').blur(); };
  $('touchdash').addEventListener('pointerdown', () => { wantDash = true; });

  showMute();
  new ResizeObserver(view.resize).observe(cv);
  menu();
  requestAnimationFrame(frame);
  window.__game = { get world() { return world; } }; // pratique dans la console
})();
