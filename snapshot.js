// Состояние боя для гостя: только простые данные, без функций и ссылок на объекты
const KEYS = ['id', 'kind', 'team', 'x', 'y', 'r', 'color', 'hp', 'state', 'animT', 'face', 'ult', 'energy'];
export function snapshot(w, events) {
  const ents = [...w.entities.values()].map(e => ({ ...Object.fromEntries(KEYS.filter(k => e[k] !== undefined).map(k => [k, e[k]])),
    ...(e.kind === 'fighter' && { status: { ...e.status }, cd: { ...e.cd }, mod: !!e.mod }) }));
  return { time: w.time, night: !!w.night, walls: w.walls.map(o => ({ ...o })), ents, events };
}
export function mirror(arena, defs) {
  const w = { arena, walls: arena.walls, night: false, time: 0, entities: new Map(),
    fighters: () => [...w.entities.values()].filter(e => e.kind === 'fighter').sort((a, b) => a.team - b.team),
    apply(s) {
      const next = new Map();
      for (const e of s.ents) {
        const old = w.entities.get(e.id);
        // интерполяция: рисуемая позиция догоняет присланную; телепорт переносим сразу
        const smooth = old && Math.hypot(old.x - e.x, old.y - e.y) < 40;
        next.set(e.id, { ...e, def: defs[e.team], status: e.status || {}, tx: e.x, ty: e.y, x: smooth ? old.x : e.x, y: smooth ? old.y : e.y });
      }
      Object.assign(w, { entities: next, walls: s.walls, night: s.night, time: s.time });
    },
    step(dt) { const k = Math.min(1, dt * 18); for (const e of w.entities.values()) { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.animT = (e.animT || 0) + dt; } }
  };
  return w;
}
