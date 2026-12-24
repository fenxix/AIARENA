// Прицел: способность «прогоняется вхолостую», поэтому форма совпадает с настоящим ударом
import { slots, isMelee } from './manual.js';
function shapes(def, id, dir, d) {
  const out = [], target = { id: -1, x: dir.x * d, y: dir.y * d, status: [] };
  if (id === 'attack') return [isMelee(def) ? { cone: Math.atan2(dir.y, dir.x), arc: 1.8, len: 26 } : { line: dir, len: 130, width: 4 }];
  const api = new Proxy({}, { get: (_, name) => (...v) => {
    const o = v[0] || {};
    if (name === 'self') return { id: -2, x: 0, y: 0, hp: def.hp, energy: 100, face: dir.x < 0 ? -1 : 1, status: [] };
    if (name === 'sweep') out.push({ cone: o.angle, arc: o.arc, len: o.len });
    if (name === 'shoot') out.push({ line: { x: o.dx, y: o.dy }, len: Math.min((o.speed || 150) * 3, 220), width: (o.r || 2) * 2 });
    if (name === 'area') out.push({ x: v[0], y: v[1], r: v[2] });
    if (['zone', 'field', 'terrain'].includes(name)) out.push({ x: o.x, y: o.y, r: o.r });
    if (name === 'barrier') out.push({ rect: [o.x, o.y, o.w, o.h] });
    if (name === 'dash') out.push({ line: { x: v[0], y: v[1] }, len: 60, width: 3 });
    if (name === 'move') out.push({ x: v[0], y: v[1], r: 6 });
    if (name === 'damage') out.push({ x: target.x, y: target.y, r: 8 });
  } });
  try { def.abilities[id].run(api, target); } catch {}
  return out.length ? out : [{ x: 0, y: 0, r: 14 }];
}
export function drawAim(ctx, f, cam, def, slot, aimed, foe) {
  const id = slot === 'attack' ? 'attack' : slots(def)[slot];
  if (!id) return;
  const raw = aimed || (foe && { x: foe.x - f.x, y: foe.y - f.y }) || { x: f.face, y: 0 }, n = Math.hypot(raw.x, raw.y) || 1;
  const dir = { x: raw.x / n, y: raw.y / n }, max = def.abilities[id]?.info?.max ?? 120, range = max < 20 ? 150 : max;
  const d = foe && !aimed && n <= range ? n : Math.min(range, 90);
  const z = cam.zoom >= 1 ? Math.round(cam.zoom) : cam.zoom, { width: W, height: H } = ctx.canvas;
  ctx.save();
  ctx.setTransform(z, 0, 0, z, Math.round(W / 2 - Math.round(cam.x) * z), Math.round(H / 2 - Math.round(cam.y) * z));
  ctx.translate(f.x, f.y);
  ctx.fillStyle = '#c9cbd966'; ctx.strokeStyle = '#e6e8f0cc'; ctx.lineWidth = 1;
  for (const s of shapes(def, id, dir, d)) {
    ctx.beginPath();
    if (s.cone !== undefined) { ctx.moveTo(0, 0); ctx.arc(0, 0, s.len, s.cone - s.arc / 2, s.cone + s.arc / 2); ctx.closePath(); }
    else if (s.line) {
      const a = Math.atan2(s.line.y, s.line.x);
      ctx.save(); ctx.rotate(a); ctx.rect(0, -s.width / 2, s.len, s.width); ctx.restore();
    } else if (s.rect) ctx.rect(...s.rect);
    else ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
