import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP, validateFighter } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { ANIMS, frameAt, fitCamera, addFx, stepFx } from './view.js';

const empty = { w: 200, h: 100, walls: [], surfaces: [] };
const run = (w, s) => { for (let i = 0; i < s / STEP; i++) w.update(); };
const dummy = { ...FIGHTERS.knight, think: () => ({}) };
const pair = (arena = empty) => { const w = new World(arena); return [w, w.addFighter(dummy, 50, 50, 0), w.addFighter(dummy, 60, 50, 1)]; };

test('движение', () => {
  const w = new World(empty), f = w.addFighter({ ...dummy, think: () => ({ move: { x: 1, y: 0 } }) }, 20, 50, 0);
  w.addFighter(dummy, 190, 50, 1); run(w, 1); assert.ok(f.x > 50);
});
test('стены, границы и бойцы', () => {
  const [w, a, b] = pair({ ...empty, walls: [{ x: 90, y: 0, w: 10, h: 100 }] });
  a.x = 89; b.x = 89; run(w, .2);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1);
  assert.ok(a.x <= 90 - a.r + .01 && b.x <= 90 - b.r + .01);
});
test('атака, уклонение, смерть', () => {
  const [w, a, b] = pair();
  w.api(a).damage(b.id, 10); assert.equal(b.hp, 122);
  b.status.dodge = 1; w.api(a).damage(b.id, 10); assert.equal(b.hp, 122);
  delete b.status.dodge; w.api(a).damage(b.id, 999);
  assert.equal(b.state, 'death'); assert.ok(w.over);
});
test('снаряд попадает', () => {
  const [w, a, b] = pair();
  w.api(a).shoot({ dx: 1, dy: 0, damage: 10 }); run(w, .2); assert.ok(b.hp < b.def.hp);
});
test('ошибка бойца не ломает движок', () => {
  const [w, a] = pair(); a.def = { ...dummy, think: () => { throw new Error('boom'); } };
  run(w, .1); assert.equal(a.error, 'boom');
});
test('анимация, эффекты, камера', () => {
  assert.deepEqual(frameAt(ANIMS.death, 99), ANIMS.death.frames.at(-1));
  const fx = []; addFx(fx, { type: 'burst', x: 0, y: 0, size: 5 });
  assert.equal(stepFx(fx, 2).length, 0);
  assert.equal(fitCamera([{ x: 0, y: 0 }, { x: 320, y: 200 }], 320, 200, ARENAS.stone).zoom, 1);
});
const fight = (ids, arena) => { const w = new World(ARENAS[arena], 7); setup(w, ids); for (let i = 0; i < 18000 && !w.over; i++) { w.update(); w.events.length = 0; } return w; };
test('все пары доводят бой до конца без ошибок и повторяемо', () => {
  const ids = Object.keys(FIGHTERS), stuck = [];
  for (const arena in ARENAS) ids.forEach((a, i) => ids.slice(i + 1).forEach(b => {
    const w = fight([a, b], arena);
    assert.ok(w.fighters().every(f => !f.error));
    if (!w.over) stuck.push(`${a}-${b}-${arena}`);
    assert.equal(w.time, fight([a, b], arena).time);
  }));
  assert.deepEqual(stuck, []);
});

test('API этапа 3: стена, клоны, поле, трансформация, событие', () => {
  const [w, a, b] = pair(); const api = w.api(a);
  api.barrier({ x: 100, y: 0, w: 5, h: 5, life: .1 }); api.summon({ life: .1 }); api.field({ x: 100, y: 50, r: 80, pull: 50, life: 1 }); api.transform({ scale: 2 }, .1);
  const x = b.x; run(w, .05); assert.ok(b.x > x - 1); assert.equal(a.r, a.def.size * 2);
  run(w, .2); assert.equal(w.walls.length, 0); assert.equal(a.r, a.def.size);
  b.def = { ...dummy, on: { hit: () => { throw new Error('bad'); } } }; api.damage(b.id, 1); assert.equal(b.error, 'bad');
});
test('бойцы проходят проверку и пользуются своими приёмами', () => {
  for (const [id, def] of Object.entries(FIGHTERS)) {
    assert.deepEqual(validateFighter(def), [], id);
    const used = new Set();
    for (const foe of Object.keys(FIGHTERS).filter(k => k !== id)) for (let seed = 1; seed < 4; seed++) {
      const w = new World(ARENAS.stone, seed * 99); setup(w, [id, foe]);
      for (let i = 0; i < 3600 && !w.over; i++) { w.update(); w.events.length = 0; const p = w.fighters()[0].pending; if (p) used.add(p.name); }
    }
    console.log(id, [...used].join(' '));
    assert.ok(used.size >= 3);
  }
});
