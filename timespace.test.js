import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { World, STEP } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { build, unzip, readPack } from './pack.js';

const idle = { ...FIGHTERS.knight, think: () => ({}) };
function scene() {
  const w = new World({ w: 320, h: 200, walls: [], surfaces: [] });
  const a = w.addFighter(idle, 60, 100, 0), b = w.addFighter(idle, 240, 100, 1);
  return [w, a, b, w.api(a), s => { for (let i = 0; i < s / STEP; i++) w.update(); }];
}
test('время: остановка, замедление, конец эффектов', () => {
  const [w, a, b, api, run] = scene();
  b.cd.x = 5; api.warp(b.id, 0, 1); api.warp(b.id, 1.5, 3); run(.5);
  assert.equal(b.cd.x, 5); run(1); assert.equal(b.warp, null);
  api.warp(b.id, 0, 1); assert.equal(b.warp, null);
  b.cd.x = 5; api.warp(b.id, .5, 2); run(1); assert.ok(Math.abs(b.cd.x - 4.5) < .05);
});
test('пространство: портал, обмен, клоны', () => {
  const [w, a, b, api, run] = scene();
  api.swap(b.id); assert.equal(a.x, 240);
  api.portal(w.view(b), 3); run(.1); a.x = 150; run(.1); a.x = 240; a.y = 100; run(.05); assert.ok(a.x < 150, `x=${a.x}`);
  api.clone(9, 4, 20); assert.equal([...w.entities.values()].filter(e => e.kind === 'clone').length, 4);
  run(10); assert.equal(w.entities.size, 2);
});
test('Ткач времени: ZIP и бои вчетвером', async () => {
  const buf = readFileSync('chrono-weaver.zip');
  FIGHTERS['u:c'] = build(await readPack(await unzip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length))));
  const used = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const w = new World(ARENAS.stone, seed); setup(w, ['u:c', 'mage', 'assassin', 'golem']);
    for (let i = 0; i < 18000 && !w.over; i++) { w.update(); w.events.length = 0; assert.ok(w.entities.size < 150); }
    w.fighters().forEach(f => assert.ok(!f.error, f.error));
    Object.keys(w.fighters()[0].memory.results || {}).forEach(n => used.add(n));
  }
  delete FIGHTERS['u:c'];
  console.log('ткач применял:', [...used].join(', '));
  assert.ok(used.size >= 4);
});
