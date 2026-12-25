const test = require('node:test');
const assert = require('node:assert');
const Sim = require('../js/sim.js');
const TYPES = Object.keys(Sim.ROBOTS);

function fight(seed, types, opts = {}) {
  const w = Sim.create({ seed, types, humans: [false, false], ...opts });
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
function duel(type, foe = 'enclume') {
  const w = Sim.create({ types: [type, foe], humans: [true, true] });
  w.saws = [];
  w.hammers = [];
  const [a, b] = w.bots;
  Object.assign(a, { x: 400, y: 450, a: 0 });
  Object.assign(b, { x: 400 + a.r + b.r + 1, y: 450 });
  return { w, a, b };
}
const run = (w, s) => { for (let i = 0; i < s * 60; i++) Sim.step(w); };

test('tous les duels se terminent, dans les deux sens', () => {
  for (const a of TYPES) for (const b of TYPES) for (let seed = 1; seed <= 3; seed++) fight(seed, [a, b]);
});

test('une même graine donne le même combat', () => {
  const a = fight(9, ['cyclone', 'machoire']), b = fight(9, ['cyclone', 'machoire']);
  assert.equal(a.time, b.time);
  assert.deepEqual(a.bots.map((r) => r.hp), b.bots.map((r) => r.hp));
});

test('chaque arme blesse un adversaire au contact', () => {
  for (const type of TYPES) {
    const { w, a, b } = duel(type);
    if (Sim.WEAPONS[Sim.ROBOTS[type].weapon].spins) a.spin = 1;
    a.input.fire = true;
    run(w, 0.4);
    assert.ok(b.hp < b.maxHp, type);
    assert.ok(a.dealt > 0, type);
  }
});

test('le vérin retourne l’adversaire, qui se redresse ensuite', () => {
  const { w, a, b } = duel('catapulte', 'scalpel');
  a.input.fire = true;
  let turned = false;
  for (let i = 0; i < 180; i++) { Sim.step(w); a.input.fire = false; turned ||= b.flipped > 0; }
  assert.ok(turned);
  assert.equal(b.flipped, 0);
});

test('la pince relâche toujours sa prise', () => {
  const { w, a, b } = duel('machoire');
  a.input.fire = true;
  run(w, 0.3);
  assert.ok(b.held);
  run(w, 1.8);
  assert.ok(!b.held);
});

test('l’arrière est moins blindé que l’avant', () => {
  const hit = (angle) => {
    const { w, a, b } = duel('cyclone');
    b.a = angle;
    a.spin = 1;
    a.input.fire = true;
    run(w, 0.05);
    return b.maxHp - b.hp;
  };
  assert.ok(hit(0) > hit(Math.PI) * 1.5);
});

test('les scies du sol et les pilons blessent', () => {
  const w = Sim.create({ types: ['cyclone', 'cyclone'], humans: [true, true] });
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
