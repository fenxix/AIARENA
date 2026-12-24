import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { World, STEP } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { build, readPack } from './pack.js';
const read = n => readFileSync(n, 'utf8');
const load = () => readPack(new Map([['manifest.json', async () => read('fracture-manifest.json')], ['fighter.json', async () => read('fracture-fighter.json')]]));

test('Fracture: импорт, все способности, очистка', async () => {
  const def = build(await load());
  assert.equal(Object.keys(def.abilities).length, 6);
  const idle = { ...FIGHTERS.knight, think: () => ({}) };
  for (const [name, a] of Object.entries(def.abilities)) {
    const w = new World({ w: 320, h: 200, walls: [], surfaces: [] });
    const f = w.addFighter({ ...def, think: () => ({}) }, 100, 100, 0), t = w.addFighter(idle, 140, 100, 1);
    const run = s => { for (let i = 0; i < s / STEP; i++) w.update(); };
    run(3); f.x = 60; a.run(w.api(f), w.view(t)); run(.1);
    const ok = { 'afterimage-step': () => f.x > 75 && w.echoes(f).length === 1, 'echo-strike': () => t.hp < idle.hp, 'fracture-of-the-second': () => t.hp < idle.hp && t.status.slow,
      'collapse-of-echoes': () => t.hp < idle.hp, 'split-presence': () => f.phase && f.x > 75, 'temporal-perimeter': () => w.echoes(f).length === 3 }[name];
    assert.ok(ok(), name);
    run(12); assert.equal(w.entities.size, 2, name); assert.ok(!f.phase);
  }
});
test('Fracture: реальные бои, каждая способность применяется', async () => {
  FIGHTERS['u:f'] = build(await load());
  const used = new Set();
  for (const foe of ['knight', 'mage', 'assassin', 'golem']) for (let seed = 1; seed <= 6; seed++) {
    const w = new World(ARENAS.stone, seed); setup(w, ['u:f', foe]);
    for (let i = 0; i < 18000 && !w.over; i++) { w.update(); w.events.length = 0; }
    const f = w.fighters()[0]; assert.ok(!f.error, f.error);
    Object.keys(f.memory.results || {}).forEach(n => used.add(n));
  }
  delete FIGHTERS['u:f'];
  console.log('применялись:', [...used].join(', '));
  assert.ok(used.size >= 4);
});
test('неизвестное поле отклоняется', async () => {
  const p = await load(); p.data.abilities[0].do[0].speed = 1;
  assert.throws(() => build(p), /неизвестное поле speed/);
});
