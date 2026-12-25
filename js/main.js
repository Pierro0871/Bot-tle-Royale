// Boucle de jeu, commandes et interface.
(function () {
  'use strict';
  const { CHASSIS, LEVELS, WEAPONS, PHASES, PLAYER_COLOR, STEP } = Sim;
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const view = Render.create($('game'));
  const LABELS = { zone: 'la zone', percussion: 'percussion' };

  // Le stockage peut être indisponible (navigation privée, iframe) : le jeu marche sans.
  const save = { type: 'boulon', level: 'normal', muted: false, wins: 0, games: 0, kills: 0 };
  try { Object.assign(save, JSON.parse(localStorage.getItem('bot-tle-royale') || '{}')); } catch { /* valeurs par défaut */ }
  if (!CHASSIS[save.type]) save.type = 'boulon';
  if (!LEVELS[save.level]) save.level = 'normal';
  const store = () => { try { localStorage.setItem('bot-tle-royale', JSON.stringify(save)); } catch { /* sans sauvegarde */ } };

  let world, acc = 0, last = 0, mapT = 0, endT = 0, over = false, focus = null;
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false };
  const sticks = { L: null, R: null };
  let wantDash = false;

  const screen = (s) => { body.dataset.screen = s; };
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);

  function load(opts) {
    world = Sim.create({ seed: newSeed(), ...opts });
    acc = 0;
    over = false;
    endT = 0;
    focus = world.player || world.robots[0];
    view.reset(world);
    view.cam.x = focus.x;
    view.cam.y = focus.y;
    view.cam.shake = 0;
    $('feed').textContent = '';
    body.classList.remove('watching');
  }

  function clearInput() {
    keys.clear();
    mouse.down = wantDash = false;
    for (const s of ['L', 'R']) { sticks[s] = null; $('stick' + s).classList.remove('on'); }
  }

  function start() {
    Sound.unlock();
    clearInput();
    load({ bots: 11, player: save.type, level: save.level });
    screen('play');
    document.activeElement.blur();
  }

  function menu() {
    load({ bots: 12 });
    const b = save.games ? `${save.wins} victoire${save.wins > 1 ? 's' : ''} en ${save.games} partie${save.games > 1 ? 's' : ''}. Record : ${save.kills} détruit${save.kills > 1 ? 's' : ''}.` : '';
    $('best').textContent = b;
    screen('menu');
  }

  function pause(on) {
    if (on && body.dataset.screen === 'play') {
      clearInput();
      screen('pause');
      $('resume').focus();
    } else if (!on && body.dataset.screen === 'pause') {
      screen('play');
      document.activeElement.blur();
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

  function readInput() {
    const p = world.player;
    if (!p || !p.alive) return;
    const i = p.input, on = (...k) => k.some((c) => keys.has(c));
    i.mx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    i.my = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
    if (sticks.L) { i.mx = sticks.L.dx; i.my = sticks.L.dy; }
    if (body.classList.contains('touch')) {
      const s = sticks.R;
      i.fire = !!s && Math.hypot(s.dx, s.dy) > 0.3;
      if (i.fire) i.aim = Math.atan2(s.dy, s.dx);
      else if (sticks.L && Math.hypot(i.mx, i.my) > 0.2) i.aim = Math.atan2(i.my, i.mx);
    } else {
      const m = view.toWorld(mouse.x, mouse.y);
      i.aim = Math.atan2(m.y - p.y, m.x - p.x);
      i.fire = mouse.down;
    }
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
    if (mapT <= 0) { mapT = 0.1; view.minimap($('map')); }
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
    if (!focus.alive) {
      const k = focus.killer;
      focus = k && k.alive ? k : world.robots.find((r) => r.alive);
    }
    const p = world.player;
    if (world.winner || (p && !p.alive && !over)) endT += dt;
    let area;
    if (body.dataset.screen === 'menu') {
      const m = $('menu').getBoundingClientRect();
      area = m.top > 0 ? { x: 0, y: 0, w: innerWidth, h: m.top } : { x: m.right, y: 0, w: innerWidth - m.right, h: innerHeight };
    }
    view.draw(focus, acc / STEP, dt, area);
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

  const cv = $('game');
  const setTouch = (on) => body.classList.toggle('touch', on);
  setTouch(matchMedia('(pointer: coarse)').matches);
  addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch'), true);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (body.dataset.screen !== 'play') return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'touch') {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (e.button === 0) mouse.down = true;
      if (e.button === 2) wantDash = true;
      return;
    }
    const side = e.clientX < innerWidth / 2 ? 'L' : 'R';
    if (sticks[side]) return;
    sticks[side] = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    const el = $('stick' + side);
    el.style.left = `${e.clientX}px`;
    el.style.top = `${e.clientY}px`;
    el.firstElementChild.style.transform = '';
    el.classList.add('on');
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') { mouse.x = e.clientX; mouse.y = e.clientY; return; }
    for (const side of ['L', 'R']) {
      const s = sticks[side];
      if (!s || s.id !== e.pointerId) continue;
      const dx = (e.clientX - s.x) / 50, dy = (e.clientY - s.y) / 50, k = Math.max(1, Math.hypot(dx, dy));
      s.dx = dx / k;
      s.dy = dy / k;
      $('stick' + side).firstElementChild.style.transform = `translate(${s.dx * 50}px,${s.dy * 50}px)`;
    }
  });
  const release = (e) => {
    if (e.pointerType !== 'touch') { mouse.down = false; return; }
    for (const side of ['L', 'R']) if (sticks[side] && sticks[side].id === e.pointerId) {
      sticks[side] = null;
      $('stick' + side).classList.remove('on');
    }
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  // --- Interface ---------------------------------------------------------------
  const radio = (name, id, inner) => `<label><input type="radio" name="${name}" id="${name}-${id}" value="${id}"${save[name] === id ? ' checked' : ''}><span>${inner}</span></label>`;
  $('bots').insertAdjacentHTML('beforeend', Object.entries(CHASSIS).map(([id, c]) => radio('type', id, `<canvas width="152" height="152"></canvas><b>${c.name}</b><small>${c.desc}</small>`)).join(''));
  $('levels').insertAdjacentHTML('beforeend', Object.entries(LEVELS).map(([id, l]) => radio('level', id, l.name)).join(''));
  Object.keys(CHASSIS).forEach((t) => Render.portrait($('type-' + t).nextElementSibling.firstElementChild, t, PLAYER_COLOR));
  $('setup').addEventListener('change', (e) => { save[e.target.name] = e.target.value; store(); });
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
  view.resize();
  new ResizeObserver(view.resize).observe(cv);
  menu();
  requestAnimationFrame(frame);
  window.__game = { get world() { return world; } }; // pratique dans la console
})();
