// Duel en ligne. Le créateur fait tourner le combat et envoie son état ; l'invité envoie ses
// commandes, joue une copie du combat pour réagir sans délai, puis se recale sur l'état reçu.
// Chaque message contient l'état complet : en perdre un n'a pas de conséquence.
(function (root) {
  'use strict';
  const Sim = root.Sim || require('./sim.js');
  const VERSION = 1, RATE = 0.05, KEEP = 0.8, SILENT = 1.5, GONE = 15;
  const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const num = (v, or = 0) => (Number.isFinite(v) ? v : or);
  const cut = (v) => Math.round(v * 1000) / 1000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const code = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  const cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  // --- État du combat ------------------------------------------------------------
  const NUMS = ['x', 'y', 'z', 'a', 'vx', 'vy', 'vz', 'av', 'hp', 'spin', 'cool', 'act', 'hitCd', 'hold', 'flipped', 'stun', 'boostT', 'toolCd', 'flash', 'fuel', 'burn', 'bricks', 'shield', 'frontCd', 'perch', 'hook', 'dealt'];
  const FLAGS = ['struck', 'held', 'toss', 'firing', 'jump', 'hooked'];
  const MOTION = new Set(['x', 'y', 'z', 'a', 'vx', 'vy', 'vz', 'av']);

  function pack(w) {
    return {
      t: cut(w.time), l: cut(w.left),
      b: w.bots.map((b) => [NUMS.map((k) => cut(b[k])), FLAGS.reduce((n, k, i) => n | (b[k] ? 1 << i : 0), 0), b.uses === Infinity ? -1 : b.uses, cut(b.input.mx), cut(b.input.my), b.input.fire ? 1 : 0]),
      m: w.mines.map((m) => [m.side, cut(m.x), cut(m.y), cut(m.t)]),
      h: w.hammers.map((h) => [cut(h.t), cut(h.cool)]),
      o: w.over ? [w.over.winner ? w.over.winner.side : -1, w.over.by, w.over.cause] : 0,
    };
  }

  // Recale la copie w de l'invité (robot bleu) ; rtt : aller-retour réseau en secondes.
  function apply(w, s, rtt) {
    if (!isObject(s) || !Array.isArray(s.b) || s.b.length !== 2) return;
    const ahead = num(s.t) + rtt / 2 - w.time;
    w.time += Math.abs(ahead) > 0.5 ? ahead : ahead * 0.2;
    w.left = clamp(num(s.l), 0, Sim.TIME);
    w.bots.forEach((b, i) => {
      const [list, flags, uses, mx, my, fire] = Array.isArray(s.b[i]) ? s.b[i] : [];
      if (!Array.isArray(list)) return;
      const v = {};
      NUMS.forEach((k, n) => {
        v[k] = num(list[n], b[k]);
        if (!MOTION.has(k)) b[k] = v[k];
      });
      FLAGS.forEach((k, n) => { b[k] = !!(flags & (1 << n)); });
      b.uses = uses === -1 ? Infinity : num(uses);
      // Son propre robot a déjà avancé d'un aller-retour : correction douce pour ne pas le freiner.
      const own = i === 1 && !b.held && b.perch <= 0 && b.flipped <= 0 && v.z <= 0;
      const lag = own ? rtt : rtt / 2, k = own ? 0.2 : 0.5;
      const x = v.x + v.vx * lag, y = v.y + v.vy * lag, far = Math.hypot(x - b.x, y - b.y) > 90;
      b.x += (x - b.x) * (far ? 1 : k);
      b.y += (y - b.y) * (far ? 1 : k);
      b.a += wrap(v.a + v.av * lag - b.a) * k;
      for (const f of ['vx', 'vy', 'av']) b[f] += (v[f] - b[f]) * (own ? 0.3 : 1);
      b.z = v.z;
      b.vz = v.vz;
      if (i === 0) Object.assign(b.input, { mx: num(mx), my: num(my), fire: !!fire, boost: false });
    });
    w.mines = (Array.isArray(s.m) ? s.m : []).slice(0, 6).filter(Array.isArray).map(([side, x, y, t]) => ({ side: side === 1 ? 1 : 0, x: num(x), y: num(y), t: num(t) }));
    if (Array.isArray(s.h)) w.hammers.forEach((h, i) => { if (Array.isArray(s.h[i])) { h.t = num(s.h[i][0]); h.cool = num(s.h[i][1]); } });
    if (Array.isArray(s.o) && !w.over) w.over = { winner: w.bots[s.o[0]] || null, by: s.o[1] === 'ko' ? 'ko' : 'juges', cause: String(s.o[2]).slice(0, 20) };
  }

  const WHO = ['bot', 'src', 'winner', 'loser'];
  function packEvent(w, e) {
    const o = {};
    for (const k in e) o[k] = WHO.includes(k) ? (e[k] ? e[k].side : -1) : typeof e[k] === 'number' ? Math.round(e[k] * 10) / 10 : e[k];
    return o;
  }
  function readEvent(w, o) {
    const e = { type: String(o.type), x: num(o.x), y: num(o.y), z: num(o.z), v: num(o.v), amount: clamp(num(o.amount), 0, 200), hit: !!o.hit };
    for (const k of ['cause', 'weapon', 'front', 'by']) if (typeof o[k] === 'string') e[k] = o[k].slice(0, 20);
    for (const k of WHO) e[k] = w.bots[o[k]] || null;
    if (!e.bot && !['blast', 'bump', 'slam', 'over'].includes(e.type)) return null;
    return e;
  }

  // --- Protocole --------------------------------------------------------------------
  // link : { id, send(objet), listen(fn([{ id, data }])), close() }
  // on.start({ builds, count, guest }) renvoie le monde du duel ; on.change() à chaque changement d'état.
  function duel({ link, host, build, on, now = () => performance.now() / 1000 }) {
    const d = { host, me: host ? 0 : 1, status: 'wait', match: 0, want: 0, foeReady: false, rtt: 0.08, world: null, count: 0 };
    const opened = now();
    let peer = null, foe = null, heard = 0, seenN = -1, sentAt = -1, n = 0, taps = 0, foeTaps = 0, tapped = false;
    let echo = 0, echoAt = 0, input = { mx: 0, my: 0, fire: false, boost: false };
    let log = [], serial = 0, lastEvent = 0, builds = null, inbox = [], lastT = -1;
    const set = (status) => { if (d.status !== status) { d.status = status; on.change(); } };

    link.listen((list) => {
      if (d.status === 'lost' || d.status === 'closed') return;
      const valid = list.filter((p) => p.id !== link.id && isObject(p.data) && p.data.v === VERSION && p.data.role === (host ? 'guest' : 'host'));
      const p = peer ? valid.find((q) => q.id === peer) : valid[0];
      if (!p) return;
      if (!host && p.data.with && p.data.with !== link.id) { if (d.status === 'wait') set('full'); return; }
      peer = p.id;
      foe = p.data;
      if (foe.n === seenN) return;
      const first = seenN === -1;
      seenN = foe.n;
      heard = now();
      set('linked');
      if (host) {
        echo = num(foe.p);
        echoAt = now();
        const k = num(foe.k);
        if (!first && k > foeTaps) tapped = true;
        foeTaps = k;
      } else {
        if (num(foe.e) > 0) d.rtt += (clamp(now() - foe.e - num(foe.w), 0, 0.5) - d.rtt) * 0.15;
        if (num(foe.match) > d.match && Array.isArray(foe.builds)) {
          d.match = foe.match;
          lastT = -1;
          lastEvent = 0;
          d.world = on.start({ builds: [Sim.fit(foe.builds[0]), Sim.fit(foe.builds[1])], count: clamp(num(foe.c) - d.rtt / 2, 0, 4), guest: true });
        }
        if (d.world && foe.match === d.match && isObject(foe.s) && num(foe.s.t) >= lastT) {
          lastT = num(foe.s.t);
          apply(d.world, foe.s, d.rtt);
          for (const o of Array.isArray(foe.ev) ? foe.ev : []) if (isObject(o) && num(o.i) > lastEvent) {
            lastEvent = o.i;
            const e = readEvent(d.world, o);
            if (e) inbox.push(e);
          }
        }
      }
      const ready = num(foe.ready) > d.match;
      if (ready !== d.foeReady) { d.foeReady = ready; on.change(); }
    });

    d.ready = () => { d.want = d.match + 1; on.change(); };
    d.unready = () => { d.want = 0; on.change(); };
    d.silent = () => now() - heard > SILENT;
    // Commandes de l'invité, à chaque image.
    d.control = (i) => { if (i.boost && !input.boost) taps++; input = { ...i }; };
    // Commandes reçues par le créateur ; un appui bref sur l'outil n'est jamais perdu.
    d.foeInput = () => {
      const i = foe && Array.isArray(foe.i) ? foe.i : [0, 0, 0, 0];
      const mx = num(i[0]), my = num(i[1]), k = Math.max(1, Math.hypot(mx, my)), boost = tapped || !!i[3];
      tapped = false;
      return { mx: mx / k, my: my / k, fire: !!i[2], boost };
    };
    d.record = (events) => { for (const e of events) log.push({ at: now(), o: { ...packEvent(d.world, e), i: ++serial } }); };
    d.events = () => inbox.splice(0);

    d.update = () => {
      if (d.status === 'lost' || d.status === 'closed') return;
      const t = now();
      if (d.status === 'linked' && t - heard > GONE) { set('lost'); return; }
      if (!host && d.status === 'wait' && t - opened > 8) { set('nobody'); return; }
      if (host && d.status === 'linked' && d.want > d.match && d.foeReady && !d.silent()) {
        d.match++;
        d.foeReady = false;
        builds = [Sim.fit(build()), Sim.fit(foe.build)];
        log = [];
        serial = 0;
        d.world = on.start({ builds, count: 3.2, guest: false });
      }
      if (t - sentAt < RATE) return;
      sentAt = t;
      const base = { v: VERSION, role: host ? 'host' : 'guest', with: peer, n: ++n, ready: d.want };
      if (!host) link.send({ ...base, build: Sim.fit(build()), p: t, k: taps, i: [cut(input.mx), cut(input.my), input.fire ? 1 : 0, input.boost ? 1 : 0] });
      else {
        log = log.filter((l) => t - l.at < KEEP).slice(-22);
        link.send({ ...base, match: d.match, builds, c: cut(d.count), e: echo, w: cut(t - echoAt), s: d.world ? pack(d.world) : null, ev: log.map((l) => l.o) });
      }
    };
    d.lost = () => set('lost');
    d.close = () => { d.status = 'closed'; link.close(); };
    return d;
  }

  // --- Liaisons ----------------------------------------------------------------------
  // Page Claude : les joueurs passent par le salon de la page, sans serveur à héberger.
  async function roomLink(name, lost) {
    const late = new Promise((resolve) => { setTimeout(resolve, 20000, null); });
    const lobby = await Promise.race([root.claude.use('room'), late]);
    if (!lobby) throw new Error('Le jeu en ligne n’est pas disponible ici. Ouvre la page en étant connecté à ton compte Claude.');
    const room = await lobby.join('duel-' + name.toLowerCase());
    let fn = () => {}, gone = 0, met = false;
    const link = { id: null, send: (o) => { room.presence(o).catch(() => {}); }, listen: (f) => { fn = f; }, close: () => { room.leave().catch(() => {}); } };
    await new Promise((resolve, reject) => {
      setTimeout(reject, 12000, new Error('Connexion trop lente. Réessaie.'));
      room.onPeers(({ peers }) => {
        const mine = peers.find((p) => p.sameTab);
        if (mine) { link.id = mine.peer; resolve(); }
        const others = peers.filter((p) => !p.sameTab && p.kind === 'viewer');
        met ||= others.length > 0;
        // Une coupure brève est normale : on n'annonce un départ qu'après 3 secondes seul.
        if (others.length) { clearTimeout(gone); gone = 0; } else if (met && !gone) gone = setTimeout(lost, 3000);
        fn(others.map((p) => ({ id: p.peer, data: p.presence })));
      }, () => { reject(new Error('Connexion refusée par la page.')); lost(); });
    });
    return link;
  }

  // Serveur du dépôt (server.js) : simple relais entre les deux joueurs d'un même code.
  function socketLink(name, lost) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/duel?code=${name}`);
      let fn = () => {};
      const link = { id: null, send: (o) => { if (ws.readyState === 1 && ws.bufferedAmount < 60000) ws.send(JSON.stringify(o)); }, listen: (f) => { fn = f; }, close: () => ws.close() };
      const timer = setTimeout(() => ws.close(), 10000);
      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.you) { clearTimeout(timer); link.id = m.you; resolve(link); } else if (m.left) lost(); else fn([{ id: m.id, data: m.data }]);
      };
      ws.onclose = (e) => {
        clearTimeout(timer);
        reject(new Error(e.code === 4001 ? 'Ce duel est déjà complet.' : 'Pas de serveur de duel à cette adresse. Lance le jeu avec « npm start », ou joue depuis la page Claude.'));
        lost();
      };
    });
  }

  function open(name, lost) {
    if (root.claude && root.claude.use) return roomLink(name, lost);
    if (/^http/.test(location.protocol)) return socketLink(name, lost);
    return Promise.reject(new Error('Le jeu en ligne marche depuis la page Claude, ou avec le serveur (« npm start »).'));
  }

  root.Net = { code, cleanCode, open, duel, pack, apply };
  if (typeof module !== 'undefined') module.exports = root.Net;
})(globalThis);
