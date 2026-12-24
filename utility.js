// Utility AI: необязательный инструмент. Новый тип эффекта = новая функция в SCORERS или info.score
export function incoming(s) {
  const near = (p, r) => Math.hypot(p.x - s.self.x, p.y - s.self.y) < r;
  let n = s.zones.filter(z => near(z, z.r + 6)).length * 20 + s.shots.filter(p => near(p, 45)).length * 9;
  if (s.foe.casting && s.dist < 60) n += s.foeAbilities[s.foe.casting]?.power || 10;
  else if (s.dist < 25) n += 8;
  return n;
}
const inRange = (s, i) => s.dist >= i.min && s.dist <= i.max && (!i.sight || s.sight);
export const SCORERS = {
  damage: (s, i) => inRange(s, i) ? (i.power / 10 + .5) * (s.foe.hp <= i.power ? 3 : 1) * (s.foe.casting ? 1.3 : 1) : 0,
  heal: (s, i) => {
    const missing = s.self.maxHp - s.self.hp, danger = incoming(s);
    if (missing < i.power * .6) return 0;
    const risky = s.dist < 40 && danger >= s.self.hp;
    return missing / s.self.maxHp * 7 * (risky ? .1 : s.dist < 30 ? .5 : 1);
  },
  defend: s => { const d = incoming(s); return d ? d / s.self.hp * 8 + .7 + Math.min(1, (s.memory.foe?.[s.foe.casting] || 0) * .3) : 0; },
  escape: (s, i) => s.dist < i.max ? 2 + incoming(s) / 10 : 0,
  gap: (s, i) => inRange(s, i) ? 1.5 : 0,
  control: (s, i) => inRange(s, i) ? 1.4 + (s.foe.casting ? 1 : 0) + (s.foeMelee ? .4 : 0) : 0,
  summon: s => s.minions === 0 && s.dist < 70 ? 2 : 0,
  buff: s => s.dist < 70 ? (s.self.hp < s.self.maxHp * .6 ? 3 : 1) : 0,
  block: s => s.sight && s.dist > 50 && (s.shots.length || !s.foeMelee) ? 2 : 0
};
export function choose(s, weights = {}) {
  let best, top = .8;
  for (const [name, i] of Object.entries(s.abilities)) {
    if (!s.ready(name) || s.self.energy < i.cost) continue;
    let score = (i.score || SCORERS[i.type])?.(s, i) * (weights[i.type] ?? 1) || 0;
    const r = s.memory.results?.[name];
    if (r && r.tries > 3 && i.type === 'damage') score *= .5 + Math.min(.5, r.hits / r.tries);
    if (score > top) { top = score; best = name; }
  }
  return best;
}
