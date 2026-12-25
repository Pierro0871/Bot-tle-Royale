const test = require('node:test');
const assert = require('node:assert');
const Sim = require('../js/sim.js');

function play(seed, opts = {}) {
  const w = Sim.create({ seed, bots: 12, ...opts });
  while (!w.winner && w.time < 400) {
    Sim.step(w);
    w.events.length = 0;
    for (const r of w.robots) {
      assert.ok(Number.isFinite(r.x + r.y + r.vx + r.vy + r.hp), 'état numérique valide');
      if (!r.alive) continue;
      for (const o of w.obstacles) {
        assert.ok(!(r.x > o.x && r.x < o.x + o.w && r.y > o.y && r.y < o.y + o.h), 'aucun robot dans un mur');
      }
    }
  }
  return w;
}

test('chaque partie se termine avec un seul gagnant et un classement complet', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const w = play(seed);
    assert.ok(w.winner, `graine ${seed} : pas de gagnant`);
    assert.deepEqual(w.robots.map((r) => r.place).sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1));
  }
});

test('une même graine donne la même partie', () => {
  const a = play(42), b = play(42);
  assert.equal(a.time, b.time);
  assert.equal(a.winner.name, b.winner.name);
});

test('les tirs rapides ne traversent ni robots ni murs', () => {
  const w = Sim.create({ seed: 1, bots: 1, player: 'boulon' });
  const [me, foe] = w.robots;
  Object.assign(w, { pickups: [], obstacles: [] });
  Object.assign(me, { x: 1000, y: 1200, weapon: 'rail', ammo: 5, cool: 0 });
  const shot = () => {
    Object.assign(foe, { x: 1500, y: 1200, hp: foe.maxHp, vx: 0, vy: 0 });
    me.cool = 0;
    Object.assign(me.input, { aim: 0, fire: true });
    Sim.step(w);
    me.input.fire = false;
    for (let i = 0; i < 25; i++) { Object.assign(foe, { x: 1500, y: 1200 }); foe.cool = 9; Sim.step(w); }
    return foe.maxHp - foe.hp;
  };
  assert.equal(shot(), Sim.WEAPONS.rail.dmg);
  w.obstacles = [{ x: 1200, y: 1100, w: 6, h: 200, tint: 0 }];
  assert.equal(shot(), 0);
});

test('le bouclier absorbe avant la coque, sauf contre la zone', () => {
  const w = Sim.create({ seed: 1, bots: 3 });
  const [a, b] = w.robots;
  a.shield = 10;
  Sim.hurt(w, a, 15 / Sim.BOT_VS_BOT, b, 'canon');
  assert.equal(a.shield, 0);
  assert.ok(Math.abs(a.hp - (a.maxHp - 5)) < 1e-9);
  a.hp = a.maxHp;
  a.shield = 10;
  Sim.hurt(w, a, 5, null, 'zone');
  assert.equal(a.shield, 10);
  assert.equal(a.hp, a.maxHp - 5);
});
