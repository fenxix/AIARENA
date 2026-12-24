import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { control, press, slots } from './manual.js';
import { snapshot, mirror } from './snapshot.js';

test('ручной бой: движение, атака, ульта, снимок для гостя', () => {
  for (const a of Object.keys(FIGHTERS)) {
    const w = new World({ ...ARENAS.stone, walls: [], surfaces: [] }, 3); setup(w, [a, 'mage']); w.fighters().forEach(control);
    const [f, g] = w.fighters(), run = s => { for (let i = 0; i < s / STEP; i++) w.update(); };
    const x = f.x, gx = g.x; f.input = { mx: 1, my: 0 }; run(.5); assert.ok(f.x > x); assert.equal(g.x, gx, 'боты не управляют');
    g.x = f.x + 20; g.y = f.y; const hp = g.hp; f.input = { mx: 0, my: 0 };
    assert.ok(press(w, f, { slot: 'attack' })); assert.ok(!press(w, f, { slot: 'attack' })); run(.6); assert.ok(g.hp < hp, a);
    if (slots(f.def).r) { f.ult = 50; assert.ok(!press(w, f, { slot: 'r' })); f.ult = 100; assert.ok(press(w, f, { slot: 'r' })); }
    for (const slot of ['q', 'e', 'dodge']) press(w, f, { slot, ax: 1, ay: 0 });
    run(3); assert.ok(!f.error, f.error);
    const s = JSON.parse(JSON.stringify(snapshot(w, []))), m = mirror(ARENAS.stone, [f.def, g.def]); m.apply(s); m.step(.1);
    assert.equal(m.fighters()[1].hp, g.hp);
  }
});
