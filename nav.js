// A* по сетке с учётом радиуса бойца; карта строится из текущих стен
const C = 8;
const blocked = (world, x, y, r) => x < (world.arena.cut?.(y) || 0) + r || y < r || x > world.arena.w - (world.arena.cut?.(y) || 0) - r || y > world.arena.h - r
  || world.walls.some(w => x > w.x - r && x < w.x + w.w + r && y > w.y - r && y < w.y + w.h + r);
export function lineClear(world, a, b, pad = 0) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3) || 1;
  for (let i = 1; i < n; i++) {
    const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    if (world.walls.some(w => x > w.x - pad && x < w.x + w.w + pad && y > w.y - pad && y < w.y + w.h + pad)) return false;
  }
  return true;
}
export function findPath(world, from, to, r) {
  if (lineClear(world, from, to, r)) return [to];
  const W = Math.ceil(world.arena.w / C), H = Math.ceil(world.arena.h / C);
  const cell = p => [Math.min(W - 1, p.x / C | 0), Math.min(H - 1, p.y / C | 0)];
  const [sx, sy] = cell(from), [tx, ty] = cell(to), start = sy * W + sx;
  const open = [[0, start]], cost = new Map([[start, 0]]), prev = new Map();
  let best = start, bestH = Infinity;
  while (open.length) {
    let m = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [, cur] = open.splice(m, 1)[0], cx = cur % W, cy = cur / W | 0, h = Math.hypot(tx - cx, ty - cy);
    if (h < bestH) { bestH = h; best = cur; }
    if (h === 0) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = cx + dx, y = cy + dy, id = y * W + x, px = x * C + C / 2, py = y * C + C / 2;
      if (x < 0 || y < 0 || x >= W || y >= H || blocked(world, px, py, r)) continue;
      if (dx && dy && (blocked(world, px - dx * C, py, r) || blocked(world, px, py - dy * C, r))) continue;
      const g = cost.get(cur) + Math.hypot(dx, dy);
      if (g >= (cost.get(id) ?? Infinity)) continue;
      cost.set(id, g); prev.set(id, cur); open.push([g + Math.hypot(tx - x, ty - y), id]);
    }
  }
  const path = [];
  for (let n = best; n !== start; n = prev.get(n)) path.unshift({ x: (n % W) * C + C / 2, y: (n / W | 0) * C + C / 2 });
  return path.length ? path : [to];
}
