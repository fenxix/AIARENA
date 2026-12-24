// Фон меню: замок над ареной. Неподвижная сцена рисуется один раз, оживают только огни и частицы
export function createBackground(canvas) {
  const ctx = canvas.getContext('2d'), scene = document.createElement('canvas'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let W, H, ground, lights = [], motes = [], last = 0;
  const box = (x, c, l, t, w, h) => { x.fillStyle = c; x.fillRect(l | 0, t | 0, Math.ceil(w), Math.ceil(h)); };
  function build() {
    const s = Math.max(2, Math.floor(Math.min(innerWidth, innerHeight) / 190));
    W = canvas.width = scene.width = Math.ceil(innerWidth / s); H = canvas.height = scene.height = Math.ceil(innerHeight / s);
    canvas.style.width = W * s + 'px'; canvas.style.height = H * s + 'px';
    const x = scene.getContext('2d'), mid = W / 2; ground = H * .72 | 0;
    ['#0c0a22', '#141035', '#1d1548', '#2a1b5a', '#3b246b', '#512f7a'].forEach((c, i) => box(x, c, 0, ground * i / 6, W, ground / 6 + 1));
    for (let i = 0; i < W * H / 300; i++) box(x, i % 5 ? '#8f8cc4' : '#f2e9d0', Math.random() * W, Math.random() * ground * .7, 1, 1);
    const hills = (c, base, amp, f) => { for (let l = 0; l < W; l += 2) { const h = base + Math.sin(l * f) * amp + Math.sin(l * f * 3.1) * amp / 3; box(x, c, l, ground - h, 2, h); } };
    hills('#2c2058', 34, 12, .035); hills('#211a48', 18, 8, .06);
    lights = [];
    const tower = (dx, w, h) => {
      const l = mid + dx - w / 2, t = ground - h;
      box(x, '#17123a', l, t, w, h); box(x, '#3a2d6e', l, t, 2, h);
      for (let i = 0; i < w; i += 5) box(x, '#17123a', l + i, t - 4, 3, 4);
      for (let i = 0; i < w / 2; i++) box(x, '#6b3fa0', l + i, t - 4 - i * 1.6, w - i * 2, 2);
      for (let y = t + 8; y < ground - 16; y += 12) box(x, '#ffc247', mid + dx - 1, y, 2, 4);
      lights.push([mid + dx, t - w, 8, '#5ce1e6']);
    };
    for (const k of [-1, 1]) { tower(k * W * .39, 18, H * .4); tower(k * W * .31, 24, H * .52); }
    tower(0, 34, H * .55);
    box(x, '#1d1744', W * .1, ground - 28, W * .8, 28);
    for (let i = -Math.floor(W * .36 / 20) * 20; i <= W * .36; i += 20) { box(x, '#5ce1e6', mid + i - 4, ground - 17, 8, 17); box(x, '#153f5c', mid + i - 3, ground - 15, 6, 15); }
    lights.push([mid, ground - 8, 30, '#5ce1e6']);
    box(x, '#2a2350', 0, ground, W, H - ground);
    for (let y = ground, r = 2; y < H; y += r, r += 2) { box(x, '#47396f', 0, y, W, 1); for (let i = -12; i <= 12; i++) box(x, '#3a2f60', mid + i * (r + 8) * 2, y, 1, r); }
    for (const [p, size, c] of [[.05, 26, '#5ce1e6'], [.11, 16, '#a96bff'], [.89, 18, '#5ce1e6'], [.95, 28, '#a96bff'], [.2, 10, '#a96bff'], [.8, 10, '#5ce1e6']]) {
      const cx = W * p, by = ground + size / 2;
      for (let i = 0; i < size; i++) { const w = Math.min(i, (size - i) * 3, size / 3) + 1; box(x, c, cx - w / 2, by - size + i, w / 2, 1); box(x, '#4b3a8a', cx, by - size + i, w / 2, 1); }
      lights.push([cx, by - size / 2, size, c]);
    }
    motes = Array.from({ length: Math.min(40, W / 8 | 0) }, (_, i) => [Math.random() * W, Math.random() * H, 2 + Math.random() * 5, i % 2 ? '#5ce1e6' : '#c99bff']);
    paint(0);
  }
  function paint(t) {
    ctx.drawImage(scene, 0, 0);
    for (const [l, y, r, c] of lights) {
      const g = ctx.createRadialGradient(l, y, 0, l, y, r);
      g.addColorStop(0, c + '66'); g.addColorStop(1, c + '00');
      ctx.globalAlpha = .7 + Math.sin(t * 2 + l) * .3; box(ctx, g, l - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    for (const [l, y, v, c] of motes) box(ctx, c, l + Math.sin(t + v) * 4, ((y - t * v) % H + H) % H, 1, 1);
    box(ctx, '#0c0a2240', 0, 0, W, H);
  }
  function frame(ms) {
    if (ms - last > 50 && !still.matches && !document.querySelector('.match')) { last = ms; paint(ms / 1000); }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', build); build(); requestAnimationFrame(frame);
}
