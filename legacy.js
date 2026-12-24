// Адаптер записи {type:'dash', distance:34} → внутренние действия {op}. duration и cast здесь в десятых секунды
export const isTyped = o => typeof o?.type === 'string' && !o.op && ADAPT.hasOwnProperty(o.type);
const s = v => (Number.isFinite(v) ? v / 10 : undefined);
const ADAPT = {
  dash: [['distance'], o => ({ op: 'dash', power: o.distance * 7.2 })],
  damage: [['power'], o => ({ op: 'damage', amount: o.power })],
  area: [['radius', 'power'], o => ({ op: 'area', at: 'target', r: o.radius, amount: o.power })],
  summon: [['count', 'duration'], o => ({ op: 'echo', count: o.count, seconds: s(o.duration) })],
  status: [['status', 'duration'], o => ({ op: 'status', name: o.status, seconds: s(o.duration) })],
  rewind: [['duration'], o => ({ op: 'rewind', seconds: s(o.duration) })],
  zone: [['radius', 'duration'], o => ({ op: 'terrain', type: 'mire', at: 'target', r: o.radius, seconds: s(o.duration) })],
  fx: [['style'], (o, a) => {
    const kind = { 'temporal-crack': 'burst', 'time-rift': 'rune', 'temporal-collapse': 'ring', 'phase-flicker': 'ring' }[o.style];
    if (!kind) throw new Error(`неизвестный стиль эффекта ${o.style}`);
    const fx = { op: 'fx', type: kind, size: 30 };
    if (o.style === 'temporal-collapse') return [{ op: 'collapse', amount: 10 }, fx];
    if (o.style === 'phase-flicker') return [{ op: 'phase', chance: a.power, seconds: 2.8 }, fx];
    return fx;
  }]
};
export function adapt(o, ability) {
  if (!isTyped(o)) return [o];
  const [fields, convert] = ADAPT[o.type];
  const extra = Object.keys(o).find(k => k !== 'type' && !fields.includes(k));
  if (extra) throw new Error(`неизвестное поле ${extra} в действии ${o.type}`);
  return [convert(o, ability)].flat().map(x => JSON.parse(JSON.stringify(x)));
}
