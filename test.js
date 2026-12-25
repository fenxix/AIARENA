import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP, validateFighter } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { ACTIONS, clean } from './actions.js';
import { ANIMS, frameAt, fitCamera, addFx, stepFx } from './view.js';
import { choose, SCORERS } from './utility.js';

import { readPack, build, EXAMPLE, makePrompt, similar } from './pack.js';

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
  assert.equal(fitCamera([{ x: 0, y: 0 }, { x: 480, y: 300 }], 480, 300, ARENAS.stone).zoom, 1);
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

test('обход колонны', () => {
  const w = new World({ ...empty, walls: [{ x: 90, y: 30, w: 20, h: 40 }] });
  const f = w.addFighter({ ...dummy, think: () => ({ goto: { x: 160, y: 50 } }) }, 40, 50, 0);
  w.addFighter(dummy, 190, 90, 1); run(w, 5);
  assert.ok(Math.hypot(f.x - 160, f.y - 50) < 6, `${f.x},${f.y}`);
});
const scene = over => ({ self: { x: 0, y: 0, hp: 85, maxHp: 85, energy: 100 }, foe: { x: 100, y: 0, hp: 100 }, dist: 100, sight: true, zones: [], shots: [], foeAbilities: {}, memory: {}, minions: 0, ready: () => true, abilities: { mend: FIGHTERS.mage.abilities.mend.info }, ...over });
const costless = s => { s.abilities = Object.fromEntries(Object.entries(s.abilities).map(([n, i]) => [n, { ...i, cost: 0 }])); return s; };
test('лечение при 100/75/40/15% HP', () => {
  const at = k => choose(costless(scene({ self: { x: 0, y: 0, hp: 85 * k, maxHp: 85, energy: 100 } })));
  assert.deepEqual([1, .75, .4, .15].map(at), [undefined, 'mend', 'mend', 'mend']);
  assert.equal(choose(costless(scene({ dist: 20, self: { x: 0, y: 0, hp: 7, maxHp: 85, energy: 100 } }))), undefined);
});
test('нет трат без цели и сквозь стену; память усиливает защиту', () => {
  const abilities = { slash: FIGHTERS.knight.abilities.slash.info, bolt: FIGHTERS.mage.abilities.bolt.info };
  assert.equal(choose(costless(scene({ abilities, sight: false }))), undefined);
  assert.equal(choose(costless(scene({ abilities, dist: 100 }))), 'bolt');
  const s = scene({ dist: 40, foe: { casting: 'spin', hp: 100 }, foeAbilities: { spin: { power: 18 } } });
  const before = SCORERS.defend(s); s.memory.foe = { spin: 3 }; assert.ok(SCORERS.defend(s) > before);
});
test('выход из опасной зоны', () => {
  const w = new World(ARENAS.stone), m = w.addFighter(FIGHTERS.mage, 60, 60, 0), k = w.addFighter(dummy, 250, 60, 1);
  w.api(k).zone({ x: 60, y: 60, delay: 1.5, r: 22, damage: 20 }); run(w, 1.3);
  assert.ok(Math.hypot(m.x - 60, m.y - 60) > 26);
});

test('импорт данных: пример бойца проходит проверку и сражается', async () => {
  const files = (m, f) => new Map([['x/manifest.json', async () => JSON.stringify(m)], ...(f ? [['x/fighter.json', async () => JSON.stringify(f)]] : [])]);
  const def = build(await readPack(files(EXAMPLE.manifest, EXAMPLE.fighter)));
  assert.deepEqual(validateFighter(def), []);
  for (const foe of Object.values(FIGHTERS)) {
    const w = new World(ARENAS.stone, 5);
    w.addFighter(def, 35, 100, 0); w.addFighter(foe, 285, 100, 1);
    for (let i = 0; i < 3600 && !w.over; i++) { w.update(); w.events.length = 0; }
    assert.ok(w.fighters().every(f => !f.error), w.fighters().map(f => f.error).join());
  }
  await assert.rejects(readPack(files(EXAMPLE.manifest)), /fighter\.json/);
  await assert.rejects(readPack(files({ ...EXAMPLE.manifest, apiVersion: 3 }, EXAMPLE.fighter)), /API 3/);
});

test('новые механики меняют бой', () => {
  const [w, a, b] = pair({ ...empty, w: 300 }), api = w.api(a), foe = w.api(b);
  w.api(b).fly(2); api.damage(b.id, 10); api.area(b.x, b.y, 30, 10); assert.equal(b.hp, b.def.hp); delete b.status.fly;
  const y = b.y; api.gravity(0, -1, 40, 1); run(w, .5); assert.ok(b.y < y - 10); run(w, 1); assert.equal(w.gravity, null);
  let seen; b.def = { ...dummy, think: s => { seen = s.sight; return {}; } }; a.x = 20; b.x = 200; b.stateT = 0;
  api.night(3); run(w, .5); assert.equal(seen, false); run(w, 3); assert.equal(seen, true);
  a.x = 150; api.rewind(4); assert.ok(a.x < 100);
  b.x = a.x + 30; b.y = a.y; let hp = b.hp; api.sweep({ angle: 0, arc: 2, len: 40, damage: 10, color: '#fff' }); run(w, .6); assert.ok(b.hp < hp);
  hp = b.hp; api.terrain({ x: b.x, y: b.y, r: 30, type: 'lava', life: 2, color: '#f00' }); run(w, 1); assert.ok(b.hp < hp);
});
test('формат v2: безногие существа, v1 без новых действий, сходство и промпт', () => {
  const m = { ...EXAMPLE.manifest, apiVersion: 2 }, parts = { body: EXAMPLE.fighter.parts.body };
  const data = { ...EXAMPLE.fighter, parts, abilities: [{ id: 'up', type: 'buff', do: [{ op: 'fly' }] }] };
  assert.deepEqual(validateFighter(build({ manifest: m, data })), []);
  assert.throws(() => build({ manifest: EXAMPLE.manifest, data }), /apiVersion 2/);
  assert.ok(similar(data, data)); assert.ok(!similar(data, EXAMPLE.fighter));
  assert.match(makePrompt([{ manifest: m, data }]), /Void Reaper/);
});

test('каждое действие реестра выполняется; ошибки понятны', async () => {
  for (const name in ACTIONS) { const [w, a, b] = pair(); ACTIONS[name].run(clean({ op: name }), w.api(a), w.view(b), 10, { range: [0, 99] }); run(w, 1); assert.ok(!a.error && !b.error, name); }
  const manifest = { ...EXAMPLE.manifest, apiVersion: 2 };
  const data = { ...EXAMPLE.fighter, abilities: [{ id: 'skill', type: 'escape', do: [{ rewind: { seconds: 2 } }] }] };
  assert.deepEqual(validateFighter(build({ manifest, data })), []);
  const bad = (change, text) => { const d = structuredClone(data); change(d); assert.throws(() => build({ manifest, data: d }), text); };
  bad(d => (d.abilities[0].do = [{ warp: {} }]), /Неизвестное действие warp в способности skill/);
  bad(d => (d.parts.body = 'g,1,1,1,1'), /цветовой ключ g в parts\.body/);
  bad(d => (d.abilities[0].do[0].rewind.seconds = 'x'), /seconds в rewind/);
  assert.throws(() => build({ manifest: { ...manifest, apiVersion: 3 }, data }), /API 3 не поддерживается/);
  await assert.rejects(readPack(new Map([['manifest.json', async () => '{']])), /JSON/);
});

test('генерация: ID чинится до сборки ZIP, имя не меняется', async () => {
  const { fixReply, slug, ID_OK } = await import('./pack.js');
  const id = (rawId, name = 'Боец') => fixReply({ manifest: { id: rawId, name } }).manifest.id;
  assert.equal(id('stone_golem'), 'stone_golem');
  assert.equal(id('void-reaper'), 'void-reaper');
  assert.equal(id('Stone Golem!'), 'stone_golem');
  assert.equal(id('Каменный голем'), 'kamennyy_golem');
  assert.equal(id('', 'Три лягушки'), 'tri_lyagushki');
  assert.equal(id(undefined, 'Демон пустоты'), 'demon_pustoty');
  assert.equal(id('__ Қара--Жел __'), 'qara--zhel');
  for (const bad of ['', null, 5, '___', '石像', '123', 'x'.repeat(39) + ' y']) assert.match(id(bad, bad), ID_OK);
  assert.ok(slug('я'.repeat(60)).length <= 40);
  const r = fixReply({ manifest: { id: 'a', name: 'Каменный голем' }, fighter: { abilities: [{ id: 'Удар', do: [{ op: 'heal', amount: 1, note: 'x' }] }, { id: 'удар', do: [] }, { do: [] }] } });
  assert.equal(r.manifest.name, 'Каменный голем');
  assert.equal(r.manifest.apiVersion, 2);
  assert.deepEqual(r.fighter.abilities.map(a => a.id), ['udar', 'udar_2', 'ability']);
  assert.deepEqual(r.fighter.abilities[0].do, [{ op: 'heal', amount: 1 }]);
});

test('ответ ИИ: неэкранированные кавычки в svg', async () => {
  const { parseReply } = await import('./pack.js');
  const bad = 'вот: {"svg":"<svg viewBox="0 0 96 96"><g id="a"></g></svg>","n":1}';
  assert.equal(parseReply(bad).svg, "<svg viewBox='0 0 96 96'><g id='a'></g></svg>");
  const good = JSON.stringify({ svg: '<svg id="a"></svg>' });
  assert.equal(parseReply(good).svg, '<svg id="a"></svg>');
});
