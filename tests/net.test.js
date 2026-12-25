'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../js/sim.js');
const Net = require('../js/net.js');
const { createServer } = require('../server.js');

// Deux joueurs reliés par un réseau simulé : délai aller et part de messages perdus.
function table({ delay = 0.08, loss = 0.1, seed = 3 } = {}) {
  let t = 0, r = seed, biggest = 0;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const mail = [], ears = {};
  const link = (id, to) => ({ id, listen: (f) => { ears[id] = f; }, close() {}, send(o) {
    const text = JSON.stringify(o);
    biggest = Math.max(biggest, Buffer.byteLength(text));
    if (rnd() >= loss) mail.push({ at: t + delay * (0.8 + rnd() * 0.4), to, id, text });
  } });
  const heard = [];
  const side = (host, build) => {
    const me = {};
    me.d = Net.duel({ link: link(host ? 'h' : 'g', host ? 'g' : 'h'), host, build: () => build, now: () => t, on: { change() {}, start: ({ builds, guest }) => {
      me.w = Sim.create({ seed: 5, builds, humans: [true, true] });
      me.w.ghost = guest;
      return me.w;
    } } });
    return me;
  };
  const h = side(true, { weapon: 'scie', tool: 'mine' }), g = side(false, { weapon: 'tambour', tool: 'turbo' });
  const tick = (act = () => {}, up = true) => {
    t += Sim.STEP;
    for (const m of mail.filter((m) => m.at <= t)) { mail.splice(mail.indexOf(m), 1); ears[m.to]([{ id: m.id, data: JSON.parse(m.text) }]); }
    if (up) h.d.update();
    g.d.update();
    act(h, g, t);
    if (h.w && up) { h.w.bots[1].input = h.d.foeInput(); Sim.step(h.w); h.d.record(h.w.events); h.w.events.length = 0; }
    if (g.w) { g.d.control(g.w.bots[1].input); Sim.step(g.w); g.w.events.length = 0; heard.push(...g.d.events()); }
  };
  return { h, g, tick, heard, biggest: () => biggest };
}
const until = (T, cond, act, max = 9000) => { for (let i = 0; i < max && !cond(); i++) T.tick(act); assert.ok(cond()); };

test('le duel ne démarre que quand les deux joueurs sont prêts', () => {
  const T = table();
  for (let i = 0; i < 60; i++) T.tick();
  assert.equal(T.h.d.status, 'linked');
  assert.equal(T.g.d.status, 'linked');
  T.h.d.ready();
  for (let i = 0; i < 60; i++) T.tick();
  assert.equal(T.h.w, undefined);
  T.g.d.ready();
  until(T, () => T.h.w && T.g.w, undefined, 120);
  assert.equal(T.g.w.bots[1].build.weapon, 'tambour');
});

test('malgré délai et pertes, l’invité voit le même combat', () => {
  for (const seed of [3, 11, 29]) {
    const T = table({ seed });
    T.h.d.ready();
    T.g.d.ready();
    let gap = 0, count = 0;
    until(T, () => T.h.w?.over && T.g.w.over, (h, g, t) => {
      if (!h.w || !g.w) return;
      const [a, b] = h.w.bots, [ga, gb] = g.w.bots;
      Object.assign(a.input, { mx: Math.sign(b.x - a.x), my: (b.y - a.y) / 200, fire: true });
      Object.assign(gb.input, { mx: Math.sin(t), my: Math.cos(t * 0.7), fire: true });
      gap += Math.hypot(ga.x - a.x, ga.y - a.y) + Math.hypot(gb.x - b.x, gb.y - b.y);
      count += 2;
    });
    assert.ok(gap / count < 40, `écart moyen ${gap / count}`);
    for (let i = 0; i < 60; i++) T.tick();
    assert.equal(T.g.w.over.winner?.side, T.h.w.over.winner?.side);
    assert.deepEqual(T.g.w.bots.map((b) => Math.round(b.hp)), T.h.w.bots.map((b) => Math.round(b.hp)));
    assert.equal(T.heard.filter((e) => e.type === 'over').length, 1);
    assert.ok(T.biggest() < 4096, `message de ${T.biggest()} octets`);
    // Revanche.
    T.h.d.ready();
    T.g.d.ready();
    until(T, () => T.h.d.match === 2 && T.g.d.match === 2, undefined, 240);
    assert.equal(T.g.w.over, null);
  }
});

test('un appui bref de l’invité sur l’outil part une seule fois', () => {
  const T = table({ loss: 0.3 });
  T.h.d.ready();
  T.g.d.ready();
  until(T, () => T.h.w && T.g.w, undefined, 240);
  for (let i = 0; i < 30; i++) T.tick();
  let uses = 0, first = true;
  for (let i = 0; i < 400; i++) {
    const before = T.h.w.bots[1].toolCd;
    T.tick((h, g) => { g.w.bots[1].input.boost = first; first = false; });
    if (T.h.w.bots[1].toolCd > before) uses++;
  }
  assert.equal(uses, 1);
});

test('un créateur muet est signalé, puis déclaré parti', () => {
  const T = table();
  for (let i = 0; i < 60; i++) T.tick();
  assert.equal(T.g.d.silent(), false);
  for (let i = 0; i < 180; i++) T.tick(undefined, false);
  assert.equal(T.g.d.silent(), true);
  for (let i = 0; i < 900; i++) T.tick(undefined, false);
  assert.equal(T.g.d.status, 'lost');
});

test('des données malveillantes ne cassent rien', () => {
  const w = Sim.create({ builds: ['scie', 'marteau'] });
  for (const s of [null, 5, {}, { b: [1, 2] }, { b: [[[1e999, 'x']], [null]] }, { b: [[[]], [[]]], m: [[9, 'x'], 3], h: [1, 2], o: [7, {}, {}] }]) Net.apply(w, s, 0.1);
  for (const b of w.bots) for (const k of ['x', 'y', 'hp', 'a']) assert.ok(Number.isFinite(b[k]));
  Sim.step(w);
  assert.equal(Sim.fit({ weapon: 'constructor', move: '__proto__', tool: 'toString' }).weapon, 'scie');
  assert.equal(Sim.fit({ tool: 'toString' }).tool, 'turbo');
  assert.equal(Sim.fit(null).weapon, 'scie');
});

test('le serveur relaie à deux, refuse le troisième et protège les fichiers', async (t) => {
  const server = createServer();
  await new Promise((ok) => { server.listen(0, ok); });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const at = `localhost:${server.address().port}`, inbox = [];
  const dial = () => new Promise((ok) => {
    const ws = new WebSocket(`ws://${at}/duel?code=ABCD`);
    ws.onclose = (e) => ok(e.code);
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.you) ok(ws); else inbox.push(m); };
  });
  const a = await dial(), b = await dial();
  assert.equal(await dial(), 4001);
  a.send('pas du json');
  a.send('{"x":1}');
  await new Promise((ok) => { setTimeout(ok, 100); });
  assert.deepEqual(inbox.map((m) => m.data), [{ x: 1 }]);
  a.close();
  await new Promise((ok) => { setTimeout(ok, 100); });
  assert.equal(inbox.at(-1).left, true);
  b.close();
  for (const [url, status] of [['/', 200], ['/js/net.js', 200], ['/server.js', 404], ['/package.json', 404], ['/js/..%2fserver.js', 404], ['/.git/config', 404]]) assert.equal((await fetch(`http://${at}${url}`)).status, status, url);
});

test('un code inconnu est signalé, un troisième joueur est refusé', () => {
  let t = 0, ear;
  const join = () => Net.duel({ link: { id: 'moi', send() {}, listen: (f) => { ear = f; }, close() {} }, host: false, build: () => 'scie', now: () => t, on: { change() {}, start() {} } });
  const a = join();
  t = 9;
  a.update();
  assert.equal(a.status, 'nobody');
  const b = join();
  ear([{ id: 'h', data: { v: 2, role: 'host', with: 'autre', n: 1 } }]);
  assert.equal(b.status, 'full');
});
