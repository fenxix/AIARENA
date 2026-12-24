// Мелкие предметы на полу (без столкновений): [цвет, x, y, ширина, высота]
const PROPS = {
  stone: [[['#d8d0b8', -3, 0, 7, 2], ['#d8d0b8', -1, -4, 4, 4], ['#2f2a48', 0, -3, 1, 1]], [['#8780a8', -5, 0, 6, 4], ['#6a638c', 2, 2, 4, 3]], [['#8c1f31', -6, -4, 12, 9], ['#ffc247', -1, -1, 2, 3]]],
  forest: [[['#f2e9d0', -1, 0, 2, 4], ['#c8364a', -4, -3, 8, 3], ['#fff', -2, -3, 1, 1]], [['#23533a', -8, -3, 16, 7], ['#3b7a4a', -5, -6, 9, 4]], [['#5a3a24', -7, 0, 14, 5], ['#b08a52', -7, 0, 3, 5]]],
  ice: [[['#eaf8ff', -7, 0, 14, 4], ['#eaf8ff', -4, -3, 8, 3]], [['#5ce1e6', -1, -8, 3, 10], ['#d6f1ff', 2, -4, 3, 6]], [['#fff', -4, -2, 9, 7], ['#fff', -2, -8, 5, 6], ['#17132b', -1, -6, 1, 1], ['#ff8a3d', 1, -5, 3, 1]]],
  lava: [[['#ff7a3d', -7, 0, 8, 1], ['#ffd166', 0, 1, 2, 4], ['#ff7a3d', 1, 4, 7, 1]], [['#d8d0b8', -3, -3, 6, 5], ['#35242c', -2, -2, 1, 2], ['#35242c', 1, -2, 1, 2]], [['#1c1218', -6, -2, 12, 6], ['#1c1218', -3, -6, 5, 4]]],
  desert: [[['#3b7a4a', -2, -9, 4, 13], ['#3b7a4a', -6, -6, 3, 5], ['#3b7a4a', 3, -8, 3, 5]], [['#f2e9d0', -6, 0, 12, 2], ['#f2e9d0', -7, -1, 2, 4], ['#f2e9d0', 5, -1, 2, 4]], [['#a8562f', -3, -5, 7, 9], ['#a8562f', -2, -7, 5, 2], ['#ffc247', -3, -2, 7, 1]]]
};
// Композиция задана вручную и симметрична; layer: floor | props | air
export function drawDecor(box, world, layer) {
  const a = world.arena, t = world.time, forest = a.theme === 'forest';
  if (layer === 'floor') {
    const kinds = PROPS[a.theme] || [];
    for (let i = 0; i < 24 && kinds.length; i++) {
      const x = 30 + (i * 83) % (a.w / 2 - 40), y = 24 + (i * 47) % (a.h - 48);
      for (const px of [x, a.w - x]) for (const [c, dx, dy, w, h] of kinds[i % kinds.length]) box(c, px + dx, y + dy, w, h);
    }
    for (let i = 0; i < 70; i++) {
      const x = (i * 97) % a.w, y = (i * 61) % a.h;
      if (forest) { const s = Math.round(Math.sin(t * 2 + x / 20)); box('#4f8a4c', x, y, 1, 3); box('#6fae5a', x + 2 + s, y - 1, 1, 4); if (i % 9 === 0) box('#ffd6e8', x + 1, y - 2, 2, 2); }
      else if (i % 2) { box('#2f2a48', x, y, 5, 1); box('#2f2a48', x + 4, y + 1, 1, 3); }
      else { box('#6a638c', x, y, 3, 2); box('#2f2a48', x, y + 2, 3, 1); }
    }
    if (forest) a.surfaces.forEach(s => { for (let i = 0; i < 9; i++) box('#8fd0d8', s.x + (i * 23 + t * 6) % (s.w - 6), s.y + 4 + i * 5, 5, 1); });
    else for (let i = 0; i < 32; i++) box(Math.sin(t * 2 + i / 3) > .5 ? '#5ce1e6' : '#6b4fd1', a.w / 2 + Math.cos(i / 32 * 6.283) * 34, a.h / 2 + Math.sin(i / 32 * 6.283) * 34, 2, 2);
  } else if (layer === 'props') {
    for (let x = 0; x <= a.w; x += 32) for (const y of [-4, a.h + 6]) {
      if (forest) { box('#163024', x - 12, y - 10, 24, 14); box('#23533a', x - 8, y - 14, 16, 10); box('#3b7a4a', x - 4, y - 12, 6, 3); }
      else { box('#2a2542', x - 14, y - 8, 28, 12); box('#5d5682', x - 14, y - 8, 28, 3); if (y < 0 && x % 64 === 32) { box('#a8324a', x - 4, y - 5, 8, 14); box('#ffc247', x - 1, y, 2, 3); } }
    }
    world.walls.filter(w => !w.life).forEach(w => {
      const cx = w.x + w.w / 2;
      if (forest) { box('#5a3a24', cx - 3, w.y - 2, 6, w.h); box('#1f4a30', cx - 11, w.y - 12, 22, 11); box('#2f6b42', cx - 8, w.y - 17, 16, 8); box('#56975a', cx - 5, w.y - 15, 6, 3); }
      else { box('#a9a2c8', w.x - 2, w.y - 3, w.w + 4, 4); box('#5d5682', cx - 1, w.y + 4, 2, w.h - 6); }
    });
    if (!forest) for (const x of [12, a.w - 14]) for (const y of [14, a.h - 14]) { box('#7a4a2a', x, y, 2, 8); box('#ffc247', x - 1, y - 4 - (Math.sin(t * 13 + x + y) > 0), 4, 4); }
  } else for (let i = 0; i < 18; i++) box(forest ? '#c8e06a88' : '#f2e9d044', (i * 53 + t * (4 + i % 4)) % a.w, (i * 37 + t * (forest ? 9 : -3) + a.h * 9) % a.h, forest ? 2 : 1, 1);
}
