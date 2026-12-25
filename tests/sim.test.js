const test = require('node:test');
const assert = require('node:assert');
const Sim = require('../js/sim.js');
const TYPES = Object.keys(Sim.WEAPONS);

function fight(seed, builds, opts = {}) {
  const w = Sim.create({ seed, builds, humans: [false, false], ...opts });
  while (!w.over) {
    Sim.step(w);
    w.events.length = 0;
    for (const b of w.bots) {
      assert.ok(Number.isFinite(b.x + b.y + b.z + b.a + b.vx + b.vy + b.hp), 'état numérique valide');
      assert.ok(b.x >= 0 && b.y >= 0 && b.x <= Sim.SIZE && b.y <= Sim.SIZE && b.z >= 0, 'robot dans la cage');
    }
    assert.ok(w.time < Sim.TIME + 1, 'le combat se termine à temps');
  }
  return w;
}

// Place le robot rouge arme contre le bleu, au centre et sans piège.
function duel(type, foe = 'marteau') {
  const w = Sim.create({ builds: [type, foe], humans: [true, true] });
  w.saws = [];
  w.hammers = [];
  const [a, b] = w.bots;
  Object.assign(a, { x: 400, y: 450, a: 0 });
  Object.assign(b, { x: 400 + a.r + b.r + 1, y: 450 });
  return { w, a, b };
}
const disarm = (b) => { b.gun = { ...b.gun, reach: -999 }; };
const run = (w, s) => { for (let i = 0; i < s * 60; i++) Sim.step(w); };

test('tous les duels se terminent, dans les deux sens', () => {
  for (const a of TYPES) for (const b of TYPES) for (let seed = 1; seed <= 2; seed++) fight(seed, [a, b]);
});

test('une même graine donne le même combat', () => {
  const a = fight(9, ['barre', 'pince']), b = fight(9, ['barre', 'pince']);
  assert.equal(a.time, b.time);
  assert.deepEqual(a.bots.map((r) => r.hp), b.bots.map((r) => r.hp));
});

test('chaque arme blesse un adversaire au contact', () => {
  for (const type of TYPES) {
    const { w, a, b } = duel(type);
    if (Sim.WEAPONS[type].spins) a.spin = 1;
    disarm(b);
    run(w, 0.4);
    assert.ok(b.hp < b.maxHp, type);
    assert.ok(a.dealt > 0, type);
  }
});

test('le vérin retourne l’adversaire, qui se redresse ensuite', () => {
  const { w, a, b } = duel('verin', 'scie');
  a.input.fire = true;
  let turned = false;
  for (let i = 0; i < 180; i++) { Sim.step(w); a.input.fire = false; turned ||= b.flipped > 0; }
  assert.ok(turned);
  assert.equal(b.flipped, 0);
});

test('la pince relâche toujours sa prise', () => {
  const { w, a, b } = duel('pince');
  a.input.fire = true;
  run(w, 0.3);
  assert.ok(b.held);
  run(w, 1.8);
  assert.ok(!b.held);
});

test('l’arrière est moins blindé que l’avant', () => {
  const hit = (angle) => {
    const { w, a, b } = duel('barre');
    b.a = angle;
    a.spin = 1;
    a.input.fire = true;
    run(w, 0.05);
    return b.maxHp - b.hp;
  };
  assert.ok(hit(0) > hit(Math.PI) * 1.5);
});

test('les scies du sol et les pilons blessent', () => {
  const w = Sim.create({ builds: ['barre', 'barre'], humans: [true, true] });
  const [a, b] = w.bots;
  let floor = 0, slam = 0;
  for (let i = 0; i < 600; i++) {
    Object.assign(a, { x: w.saws[0].x, y: w.saws[0].y, vx: 0, vy: 0, hp: 100 });
    Object.assign(b, { x: w.hammers[2].x, y: w.hammers[2].y, vx: 0, vy: 0, hp: 100 });
    Sim.step(w);
    for (const e of w.events) if (e.type === 'hit') { floor += e.cause === 'sol'; slam += e.cause === 'pilon'; }
    w.events.length = 0;
  }
  assert.ok(floor > 0 && slam > 0);
});

test('à la fin du temps, les juges désignent le robot le moins abîmé', () => {
  const w = Sim.create({ humans: [true, true] });
  w.bots[0].hp = 40;
  w.left = 0.01;
  Sim.step(w);
  assert.equal(w.over.by, 'juges');
  assert.equal(w.over.winner, w.bots[1]);
});

const PARTS = Object.entries(Sim.PARTS).flatMap(([slot, list]) => Object.keys(list).map((id) => ({ [slot]: id })));

test('chaque pièce d’atelier donne un combat valide', () => {
  for (const part of PARTS) for (const type of ['scie', 'coque', 'pince']) fight(4, [{ weapon: type, ...part }, 'marteau']);
});

test('un montage inconnu ou incomplet est réparé', () => {
  assert.deepEqual(Sim.fit({ weapon: 'licorne', move: 'pattes', tool: 'x' }), { base: 'aspirateur', weapon: 'scie', move: 'pattes', front: 'aucun', guard: 'aucune', tool: 'turbo' });
});

// Le rouge fonce sur le bleu à la vitesse donnée.
function ram(front, speed, foe = {}) {
  const { w, a, b } = duel({ weapon: 'scie', front }, { weapon: 'scie', ...foe });
  Object.assign(b, { x: 540 });
  disarm(a);
  disarm(b);
  let top = 0, stuck = false, turned = false;
  for (let i = 0; i < 90; i++) {
    if (b.hp === b.maxHp && !b.perch) a.vx = speed;
    Sim.step(w);
    top = Math.max(top, b.z);
    stuck ||= b.perch > 0;
    turned ||= b.flipped > 0;
  }
  return { top, stuck, turned, lost: b.maxHp - b.hp };
}

test('la pelle soulève en fonçant, et retourne avec de l’élan', () => {
  const slow = ram('pelle', 230), fast = ram('pelle', 520);
  assert.ok(slow.top > 20 && !slow.turned);
  assert.ok(fast.top > slow.top && fast.turned);
  assert.equal(ram('aucun', 230).top, 0);
  assert.equal(ram('pelle', 60).top, 0);
});

test('deux pelles face à face se bloquent', () => {
  const { w, a, b } = duel({ weapon: 'scie', front: 'pelle' }, { weapon: 'scie', front: 'pelle' });
  b.a = Math.PI;
  b.x = 520;
  for (let i = 0; i < 40; i++) { a.vx = 300; Sim.step(w); assert.equal(b.z, 0); }
});

test('les fourches portent l’adversaire, les pointes blessent', () => {
  assert.ok(ram('fourches', 230).stuck);
  assert.ok(ram('pointes', 260).lost > ram('aucun', 260).lost + 2);
});

test('les pattes marchent de côté en restant face à l’adversaire', () => {
  const { w, a } = duel({ weapon: 'scie', move: 'pattes' });
  a.x = 250;
  a.input.my = 1;
  run(w, 0.5);
  assert.ok(a.y > 500);
  assert.ok(Math.abs(a.a) < 0.6);
});

test('les protections réduisent les dégâts', () => {
  const lost = (guard, cause, amount = 10) => {
    const { w, b } = duel('scie', { weapon: 'marteau', guard });
    Sim.hurt(w, b, amount, null, cause);
    return b.maxHp - b.hp;
  };
  assert.ok(lost('acier', 'scie') < lost('aucune', 'scie'));
  assert.ok(lost('arceau', 'marteau') < lost('aucune', 'marteau'));
  assert.ok(lost('reactif', 'barre') < lost('aucune', 'barre'));
});

test('les outils font leur travail', () => {
  const use = (tool, foeX, setup = () => {}) => {
    const d = duel({ weapon: 'scie', tool });
    d.b.x = foeX;
    setup(d);
    d.a.input.boost = true;
    Sim.step(d.w);
    d.a.input.boost = false;
    return d;
  };
  assert.ok(use('grappin', 700).b.vx < -200);
  assert.ok(use('saut', 700).a.vz > 0);
  assert.ok(use('bouclier', 700).a.shield > 0);
  const { a } = use('soin', 700, (d) => { d.a.hp = 50; });
  assert.equal(a.hp, 65);
  assert.equal(a.uses, 1);
  const m = use('mine', 700);
  assert.equal(m.w.mines.length, 1);
  run(m.w, 0.8);
  Object.assign(m.b, { x: m.w.mines[0].x, y: m.w.mines[0].y });
  Object.assign(m.a, { x: 600 });
  Sim.step(m.w);
  assert.equal(m.w.mines.length, 0);
  assert.ok(m.b.hp < m.b.maxHp);
});

test('le saut retombe sur l’adversaire visé', () => {
  for (const x of [560, 680]) {
    const { w, a, b } = duel({ weapon: 'scie', tool: 'saut' });
    b.x = x;
    a.input.boost = true;
    run(w, 1.4);
    assert.ok(w.events.some((e) => e.cause === 'saut'));
  }
});
