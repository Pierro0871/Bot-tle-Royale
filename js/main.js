// Boucle de jeu, commandes et interface.
(function () {
  'use strict';
  const { BASES, WEAPONS, LEVELS, PARTS, TOOLS, STEP } = Sim;
  const $ = (id) => document.getElementById(id);
  const body = document.body, cv = $('game');
  let view;
  try { view = Render.create(cv); } catch {
    $('pitch').textContent = 'Ce navigateur ne peut pas afficher la 3D (WebGL). Essaie un autre navigateur ou active l’accélération graphique.';
    $('setup').hidden = true;
    return;
  }

  // Le stockage peut être indisponible (navigation privée, iframe) : le jeu marche sans.
  const save = { mode: 'solo', red: { base: 'aspirateur', weapon: 'scie', front: 'pelle', tool: 'turbo' }, blue: { base: 'grillepain', weapon: 'marteau', move: 'pattes' }, foe: 'hasard', level: 'facile', muted: false, duels: 0, wins: 0 };
  try { Object.assign(save, JSON.parse(localStorage.getItem('bot-tle-royale') || '{}')); } catch { /* valeurs par défaut */ }
  if (!save.lessons) { save.lessons = 1; save.level = 'facile'; } // nouveau pilotage : on repart en douceur
  save.red = Sim.fit(save.red);
  save.blue = Sim.fit(save.blue);
  if (save.foe !== 'choisi') save.foe = 'hasard';
  let side = 'red'; // robot en cours de montage
  if (!LEVELS[save.level]) save.level = 'facile';
  if (!['duo', 'online'].includes(save.mode)) save.mode = 'solo';
  const store = () => { try { localStorage.setItem('bot-tle-royale', JSON.stringify(save)); } catch { /* sans sauvegarde */ } };

  let world, acc = 0, last = 0, cut = true, count = 0, endT = 0, freeze = 0, shoutT = 0, hintT = 0;
  const keys = new Set(), held = { act: false };
  let stick = null, boostTap = false;
  const screen = (s) => { body.dataset.screen = s; };
  const touch = () => body.classList.contains('touch');
  let net = null, opening = 0, notice = ''; // duel en ligne : liaison, essai de connexion en cours, message
  const versus = () => !net && world.bots.every((b) => b.human);
  const mine = () => world.bots[net ? net.me : 0];

  function clearInput() {
    keys.clear();
    held.act = boostTap = false;
    stick = null;
    $('stick').classList.remove('on');
  }

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const chance = () => ({ ...Object.fromEntries(Object.keys(PARTS).map((k) => [k, pick(Object.keys(PARTS[k]))])) });
  const picksFoe = () => save.foe === 'choisi' || (save.mode === 'duo' && !touch());

  function load(builds, humans) {
    world = Sim.create({ seed: Math.floor(Math.random() * 2 ** 31), builds, humans, level: save.level });
    acc = endT = freeze = 0;
    view.reset(world);
    view.cam.shake = 0;
  }

  function shout(text, time) {
    $('shout').textContent = text;
    $('shout').classList.remove('pop');
    void $('shout').offsetWidth; // relance l'animation
    $('shout').classList.add('pop');
    shoutT = time;
  }

  function start() {
    Sound.unlock();
    if (save.mode === 'online') {
      if (!net) connect($('ncode').value);
      else if (net.want > net.match) net.unready();
      else net.ready();
      return;
    }
    const duo = save.mode === 'duo' && !touch();
    begin([save.red, picksFoe() ? save.blue : chance()], duo, 3.2);
    $('who').textContent = duo ? '' : 'Ordinateur';
  }

  function begin(builds, two, wait) {
    clearInput();
    load(builds, [true, two]);
    world.bots.forEach((b, i) => { $('name' + i).textContent = b.name; });
    $('tname').textContent = TOOLS[mine().build.tool].name;
    // Les trois premiers duels rappellent les commandes.
    const learn = save.lessons <= 3 && !two;
    if (learn) { save.lessons++; store(); }
    $('hint').hidden = !learn;
    hintT = 9;
    $('shout').textContent = '';
    count = wait;
    cut = true;
    screen('play');
    document.activeElement.blur();
  }

  function menu() {
    load([save.red, save.blue], [true, true]);
    // Pose : le robot en montage au premier plan, l'autre derrière lui.
    const [a, b] = side === 'red' ? world.bots : [world.bots[1], world.bots[0]];
    Object.assign(a, { x: 450, y: 520, px: 450, py: 520, a: 0.95, pa: 0.95 });
    Object.assign(b, { x: 300, y: 330, px: 300, py: 330, a: 0.7, pa: 0.7 });
    $('best').textContent = save.duels ? `${save.wins} victoire${save.wins > 1 ? 's' : ''} en ${save.duels} duel${save.duels > 1 ? 's' : ''} contre l’ordinateur.` : '';
    $('shout').textContent = '';
    cut = true;
    Sound.engines(null);
    screen('menu');
    netUi();
  }

  function pause(on) {
    if (on && net) return clearInput(); // un duel en ligne ne s'arrête pas
    if (on && body.dataset.screen === 'play') {
      clearInput();
      Sound.engines(null);
      screen('pause');
      $('resume').focus();
    } else if (!on && body.dataset.screen === 'pause') {
      screen('play');
      document.activeElement.blur();
    }
  }

  const FATE = { sol: 'par les scies du sol', pilon: 'sous le pilon', vis: 'par la vis sans fin', paroi: 'contre la paroi', chute: 'en retombant', choc: 'sur un choc', mine: 'sur une mine', saut: 'sous un saut', pelle: 'd’un coup de pelle', fourches: 'par les fourches', pointes: 'sur les pointes', grappin: 'par le grappin' };
  const color = (b) => (b.side ? 'bleu' : 'rouge');
  function finish() {
    const { winner, by, cause } = world.over, duo = versus(), a = mine(), b = world.bots[1 - a.side];
    if (!duo && !net) {
      save.duels++;
      if (winner === a) save.wins++;
      store();
    }
    $('rtitle').textContent = !winner ? 'Égalité' : duo ? (winner === a ? 'Le rouge gagne' : 'Le bleu gagne') : winner === a ? 'Victoire !' : 'Défaite';
    const loser = winner === a ? b : a;
    $('rtext').textContent = !winner ? 'Les juges n’ont pas su vous départager.' : by === 'juges' ? `Les juges donnent la victoire au robot ${color(winner)}.` : `Le robot ${color(loser)} est hors service, ${FATE[cause] || (WEAPONS[cause] ? `arme fatale : ${WEAPONS[cause].name.toLowerCase()}` : 'fin du combat')}.`;
    $('rstats').innerHTML = [['Dégâts infligés', Math.round(a.dealt)], ['Dégâts reçus', Math.round(a.maxHp - a.hp)], ['Durée', `${Math.round(Sim.TIME - world.left)} s`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    clearInput();
    Sound.engines(null);
    screen('result');
    netUi();
    $('again').focus();
  }

  // --- Commandes ---------------------------------------------------------------
  // e.code désigne la place de la touche : KeyW est Z sur un clavier français.
  const MAPS = {
    solo: [{ up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], act: ['Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'Enter'] }],
    duo: [
      { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], act: ['Space', 'ShiftLeft', 'KeyE'] },
      { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], act: ['Enter', 'NumpadEnter', 'ShiftRight', 'Numpad0'] },
    ],
  };

  function readInput() {
    const th = view.view(versus(), !!net && !net.host), c = -Math.cos(th), s = -Math.sin(th); // vers le fond de l'écran
    MAPS[versus() ? 'duo' : 'solo'].forEach((map, n) => {
      const i = (n ? world.bots[n] : mine()).input, on = (k) => map[k].some((code) => keys.has(code));
      let side = on('right') - on('left'), ahead = on('up') - on('down');
      if (n === 0 && stick) { side = stick.dx; ahead = -stick.dy; }
      i.mx = c * ahead - s * side;
      i.my = s * ahead + c * side;
      i.boost = on('act') || (n === 0 && (held.act || boostTap));
    });
    boostTap = false;
    if (net && net.host) world.bots[1].input = net.foeInput();
    else if (net) net.control(mine().input);
  }

  // --- Duel en ligne -------------------------------------------------------------
  async function connect(typed) {
    const host = typed === undefined, code = host ? Net.code() : Net.cleanCode(typed), id = ++opening;
    if (code.length < 4) { opening = 0; notice = 'Entre le code à 4 lettres du duel.'; netUi(); return; }
    notice = 'Connexion…';
    netUi();
    let mineNow = null;
    try {
      const link = await Net.open(code, () => { if (mineNow) mineNow.lost(); });
      if (id !== opening) { link.close(); return; }
      net = mineNow = Net.duel({ link, host, build: () => save.red, on: {
        change: () => { if (net === mineNow) netChange(); },
        start({ builds, count: wait, guest }) {
          begin(builds, true, wait);
          world.ghost = guest;
          $('who').textContent = guest ? 'Toi' : 'Adversaire';
          return world;
        },
      } });
      net.code = code;
      notice = '';
    } catch (e) {
      if (id !== opening) return;
      notice = e.message || 'Connexion impossible. Réessaie.';
    }
    opening = 0;
    netUi();
  }

  function leave(why = '') {
    opening = 0;
    const old = net;
    net = null;
    if (old) old.close();
    notice = why;
    netUi();
  }

  const ENDS = { lost: 'L’adversaire est parti.', full: 'Ce duel est déjà complet.', nobody: 'Aucun duel ouvert avec ce code.' };
  function netChange() {
    const why = ENDS[net.status];
    if (!why) return netUi();
    // Un combat fini garde son écran de résultat.
    const s = body.dataset.screen;
    leave(why);
    if (s === 'play' || s === 'pause') menu();
  }

  function netUi() {
    const online = save.mode === 'online', linked = !!net && net.status === 'linked', waiting = linked && net.want > net.match;
    body.classList.toggle('online', online);
    body.classList.toggle('netted', !!net || !!opening);
    $('ntext').textContent = notice || (!net ? 'Crée un duel et donne le code à ton adversaire, ou entre le sien.'
      : !linked ? (net.host ? 'Donne ce code à ton adversaire. Tu peux continuer à monter ton robot.' : 'Recherche du duel…')
        : waiting ? 'En attente de l’adversaire…' : net.foeReady ? 'Ton adversaire est prêt !' : `Adversaire connecté.${net.host ? '' : ' Ton robot sera le bleu.'}`);
    $('nshow').textContent = net ? net.code : '';
    $('play').textContent = online ? (waiting ? 'Annuler' : 'Je suis prêt') : 'Combattre';
    $('play').disabled = online && !linked;
    const over = body.dataset.screen === 'result' && online;
    $('again').textContent = waiting ? 'En attente…' : 'Revanche';
    $('again').disabled = over && !linked;
    $('rnet').textContent = over ? (!net ? notice : net.foeReady && !waiting ? 'Ton adversaire veut sa revanche !' : '') : '';
    $('pause').textContent = net ? 'Quitter' : 'Pause';
  }

  addEventListener('keydown', (e) => {
    const s = body.dataset.screen;
    if (e.code === 'KeyM' && !e.repeat && s !== 'menu') $('mute').click();
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) pause(s === 'play');
    if (s !== 'play') return;
    if (/^(Space|Arrow|Enter|Numpad)/.test(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => pause(true));
  document.addEventListener('visibilitychange', () => document.hidden && pause(true));

  const setTouch = (on) => body.classList.toggle('touch', on);
  setTouch(matchMedia('(pointer: coarse)').matches);
  if (touch() && save.mode === 'duo') save.mode = 'solo';
  addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch'), true);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (body.dataset.screen !== 'play') return;
    e.preventDefault();
    if (e.pointerType !== 'touch') {
      if (e.button === 0) held.act = true;
      return;
    }
    if (stick) return;
    cv.setPointerCapture(e.pointerId);
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    const el = $('stick');
    el.style.left = `${e.clientX}px`;
    el.style.top = `${e.clientY}px`;
    el.firstElementChild.style.transform = '';
    el.classList.add('on');
  });
  addEventListener('pointermove', (e) => {
    if (!stick || stick.id !== e.pointerId) return;
    const dx = (e.clientX - stick.x) / 50, dy = (e.clientY - stick.y) / 50, k = Math.max(1, Math.hypot(dx, dy));
    stick.dx = dx / k;
    stick.dy = dy / k;
    $('stick').firstElementChild.style.transform = `translate(${stick.dx * 50}px,${stick.dy * 50}px)`;
  });
  const release = (e) => {
    if (e.pointerType !== 'touch') held.act = false;
    else if (stick && stick.id === e.pointerId) {
      stick = null;
      $('stick').classList.remove('on');
    }
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  $('tboost').addEventListener('pointerdown', () => { boostTap = true; });
  $('tboost').addEventListener('contextmenu', (e) => e.preventDefault());

  // --- Boucle ------------------------------------------------------------------
  function hud() {
    const text = (id, v) => { if ($(id).textContent !== String(v)) $(id).textContent = v; };
    const t = Math.ceil(world.left);
    text('clock', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    $('clock').classList.toggle('hot', t <= 15);
    world.bots.forEach((b, i) => {
      const t = TOOLS[b.build.tool], left = b.uses;
      $('hp' + i).style.width = `${(b.hp / b.maxHp) * 100}%`;
      text('turbo' + i, left < Infinity ? `${t.name} ×${left}` : t.name);
      $('turbo' + i).classList.toggle('ready', b.toolCd === 0 && left > 0);
    });
    const me = mine(), tool = TOOLS[me.build.tool];
    $('tboost').classList.toggle('ready', me.toolCd === 0 && me.uses > 0);
    $('tboost').style.setProperty('--fill', me.uses > 0 ? 1 - me.toolCd / tool.cool : 0);
  }

  // Au menu, le robot en montage montre son arme et sa pièce avant.
  function show(now, dt) {
    const b = world.bots[side === 'red' ? 0 : 1], g = b.gun, t = (now / 1000) % 2.6;
    b.frontCd = t > 1.5 && t < 1.9 ? 1 : 0;
    b.firing = !!g.range && t < 0.9;
    if (g.range) return;
    if (g.spins) b.spin = Math.min(1, b.spin + dt);
    else b.act = t < 0.5 ? t : -1;
    b.hold = b.build.weapon === 'pince' && t > 0.2 && t < 1 ? 1 : 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    const s = body.dataset.screen;
    if (s === 'pause') return;
    let dt = real;
    if (net) {
      net.count = count;
      net.update();
    }
    const stuck = net && s === 'play' && !world.over && net.silent();
    $('stuck').hidden = !stuck;
    if (s === 'menu') show(now, real);
    else {
      if (stuck) dt = 0;
      else if (count > 0) {
        const n = Math.ceil(count - 0.2);
        count -= real;
        const m = Math.ceil(count - 0.2);
        if (m !== n || !$('shout').textContent) { shout(m > 0 ? m : 'Combat !', 0.9); Sound.beep(m <= 0); }
        if (m <= 0) count = 0;
        dt = 0;
      } else if (freeze > 0) { freeze -= real; dt = 0; } else if (world.over && endT < 1.6) dt = real * 0.3; // ralenti du coup final
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        readInput();
        Sim.step(world);
        if (net && net.host) net.record(world.events);
        for (const e of net && !net.host ? net.events() : world.events) {
          view.event(e);
          Sound.event(e);
          if (e.type === 'hit' && e.amount > 5 && !net) freeze = 0.05;
          if (e.type === 'over') shout(e.by === 'ko' ? 'K.-O. !' : 'Temps écoulé', 2);
        }
        world.events.length = 0;
      }
      if (s === 'play') Sound.engines(world);
      if (world.over && s === 'play' && (endT += real) > 2.6) finish();
      hud();
      if (!$('hint').hidden && count <= 0 && (hintT -= real) <= 0) $('hint').hidden = true;
    }
    if (shoutT > 0 && (shoutT -= real) <= 0) $('shout').textContent = '';

    // Menu et résultat : le robot est cadré dans la place laissée libre.
    const shown = body.dataset.screen;
    const card = shown === 'menu' ? $('menu') : shown === 'result' ? $('result') : null;
    let area;
    if (card) {
      const m = card.getBoundingClientRect();
      if (innerWidth <= 640) area = { x: 0, y: 0, w: innerWidth, h: Math.max(80, m.top) };
      else if (shown === 'menu') area = { x: m.right, y: 0, w: innerWidth - m.right, h: innerHeight };
      else area = { x: 0, y: 0, w: m.left, h: innerHeight };
    }
    const face = shown === 'menu' ? world.bots[side === 'red' ? 0 : 1] : shown === 'result' ? (world.over && world.over.winner) || world.bots[0] : null;
    view.draw({ face, versus: versus(), blue: !!net && !net.host, area, cut, dt, real, alpha: acc / STEP });
    cut = false;
  }

  // --- Interface ---------------------------------------------------------------
  const radio = (name, id, inner) => `<label><input type="radio" name="${name}" id="${name}-${id}" value="${id}"${save[name] === id ? ' checked' : ''}><span>${inner}</span></label>`;
  const cards = (k) => Object.entries(PARTS[k]).map(([id, p]) => radio(k, id, `<canvas width="240" height="160"></canvas><b>${p.name}</b>`)).join('');
  const rows = (k) => Object.entries(PARTS[k]).map(([id, p]) => radio(k, id, `<b>${p.name}</b><small>${p.desc}</small>`)).join('');
  const chips = (k, title) => `<fieldset class="chips"><legend>${title}</legend>${Object.entries(PARTS[k]).map(([id, p]) => radio(k, id, p.name)).join('')}</fieldset><p class="about" id="about-${k}"></p>`;
  const TABS = {
    base: ['Base', `<fieldset class="cards"><legend>Base</legend>${cards('base')}</fieldset><p class="about" id="about-base"></p>`],
    weapon: ['Arme', `<fieldset class="cards"><legend>Arme</legend>${cards('weapon')}</fieldset><p class="about" id="about-weapon"></p>`],
    tool: ['Action', `<fieldset class="rows"><legend>Action</legend>${rows('tool')}</fieldset>`],
    extra: ['Options', chips('move', 'Pour avancer') + chips('front', 'À l’avant') + chips('guard', 'Protection')],
  };
  $('levels').insertAdjacentHTML('beforeend', Object.entries(LEVELS).map(([id, l]) => radio('level', id, l.name)).join(''));
  $('panels').innerHTML = Object.entries(TABS).map(([k, [, html]]) => `<div class="panel" data-tab="${k}">${html}</div>`).join('');
  $('tabs').innerHTML = Object.entries(TABS).map(([k, [label]]) => `<button type="button" data-tab="${k}">${label}</button>`).join('');
  let tab = 'base';
  const openTab = (k) => {
    tab = k;
    for (const el of document.querySelectorAll('.panel')) el.hidden = el.dataset.tab !== k;
    for (const el of $('tabs').children) el.setAttribute('aria-pressed', el.dataset.tab === k);
    paintCards();
  };
  // Les vignettes montrent le vrai robot : chaque arme apparaît sur la base choisie.
  const drawn = {};
  function paintCards() {
    if (tab !== 'base' && tab !== 'weapon') return;
    const build = save[side], sign = side + (tab === 'weapon' ? build.base : '');
    if (drawn[tab] === sign) return;
    drawn[tab] = sign;
    for (const id in PARTS[tab]) view.portrait($(`${tab}-${id}`).nextElementSibling.firstElementChild, tab === 'base' ? { base: id, weapon: null, move: 'roues' } : { base: build.base, weapon: id, move: 'roues' }, side === 'blue');
  }
  $('tabs').onclick = (e) => { const t = e.target.closest('button'); if (t) openTab(t.dataset.tab); };
  $('mode-' + save.mode).checked = true;
  $('foe-' + save.foe).checked = true;

  const top = (k) => Math.max(...Object.values(BASES).map((b) => b[k])) * 1.1;
  const sync = () => {
    body.classList.toggle('duo', save.mode === 'duo');
    netUi();
    body.classList.toggle('blueside', side === 'blue');
    body.classList.toggle('picks', side === 'red' || picksFoe());
    const build = save[side], q = Sim.stats(build);
    for (const k in PARTS) {
      $(`${k}-${build[k]}`).checked = true;
      if ($('about-' + k)) $('about-' + k).textContent = `${PARTS[k][build[k]].desc}.`;
    }
    paintCards();
    $('traits').innerHTML = [['Résistance', q.hp / top('hp')], ['Vitesse', q.speed / top('speed')], ['Masse', q.mass / top('mass')]].map(([k, v]) => `<div><dt>${k}</dt><dd><i style="width:${Math.min(100, v * 100)}%"></i></dd></div>`).join('');
  };
  $('setup').addEventListener('change', ({ target: { name, value } }) => {
    if (!name) return;
    if (name === 'mode') { leave(); side = 'red'; $('side-red').checked = true; }
    if (name === 'side') side = value;
    else if (PARTS[name]) save[side][name] = value;
    else save[name] = value;
    store();
    sync();
    menu();
  });
  $('shuffle').onclick = () => {
    save[side] = chance();
    store();
    sync();
    menu();
  };
  $('setup').addEventListener('submit', (e) => { e.preventDefault(); start(); });

  const showMute = () => { Sound.setMuted(save.muted); $('mute').textContent = save.muted ? 'Activer le son' : 'Couper le son'; };
  $('mute').onclick = () => { save.muted = !save.muted; store(); showMute(); $('mute').blur(); };
  $('pause').onclick = () => { if (net) { leave(); menu(); } else pause(true); };
  $('ncreate').onclick = () => { Sound.unlock(); connect(); };
  $('njoin').onclick = () => { Sound.unlock(); connect($('ncode').value); };
  $('nleave').onclick = () => leave();
  $('ncode').oninput = () => { $('ncode').value = Net.cleanCode($('ncode').value); };
  $('resume').onclick = () => pause(false);
  $('quit').onclick = menu;
  $('again').onclick = start;
  $('back').onclick = menu;

  showMute();
  openTab('base');
  sync();
  new ResizeObserver(view.resize).observe(cv);
  menu();
  requestAnimationFrame(frame);
  window.__game = { get world() { return world; }, get net() { return net; }, view }; // pratique dans la console
})();
