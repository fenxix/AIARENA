import { register, go, button } from './screens.js';
import { World, STEP } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { addFx, stepFx, fitCamera, draw } from './view.js';

const make = (tag, props) => Object.assign(document.createElement(tag), props);
function select(data, value) {
  const s = make('select');
  s.append(...Object.entries(data).map(([k, v]) => new Option(v.name, k)));
  s.value = value; return s;
}

register('battle', el => {
  el.classList.add('wide', 'battle');
  const canvas = make('canvas', { className: 'field' }), ctx = canvas.getContext('2d');
  const a = select(FIGHTERS, 'knight'), b = select(FIGHTERS, 'mage'), arena = select(ARENAS, 'stone');
  const c = select(FIGHTERS, 'assassin'), d = select(FIGHTERS, 'golem'), picks = [a, b, c, d];
  const total = select({ 2: { name: '2 бойца' }, 3: { name: '3 бойца' }, 4: { name: '4 бойца' } }, '2');
  const showPicks = () => picks.forEach((s, i) => (s.hidden = i >= +total.value));
  showPicks();
  const hud = make('p');
  let world, fx, cam, shake, paused = true, locked = false, last, acc = 0;

  function restart(run = true) {
    world = new World(ARENAS[arena.value], Date.now() % 2147483646 + 1);
    setup(world, picks.slice(0, +total.value).map(s => s.value));
    fx = []; shake = 0; cam = null; paused = !run; pause.textContent = 'Пауза';
  }
  const pause = button('Пауза', () => { paused = !paused; pause.textContent = paused ? 'Продолжить' : 'Пауза'; });
  const lock = button('Камера: следит', () => { locked = !locked; lock.textContent = locked ? 'Камера: закреплена' : 'Камера: следит'; });
  [...picks, arena, total].forEach(s => (s.onchange = () => { showPicks(); restart(false); }));
  const side = make('div', { className: 'side' });
  const any = s => { const o = s.options[Math.random() * s.options.length | 0]; s.value = o.value; s.dispatchEvent(new Event('change')); };
  side.append(button('⚔ Начать бой', () => restart()), button('🎲 Случайный бой', () => { [...picks, arena].forEach(any); restart(); }), pause, lock, hud, total, ...picks, arena, button('В меню', () => go('menu')));
  el.append(canvas, side);
  restart(false);

  function frame(ms) {
    if (!canvas.isConnected) return;
    const dt = Math.min(.1, (ms - (last ?? ms)) / 1000); last = ms;
    const k = window.devicePixelRatio || 1, w = Math.max(1, Math.round(canvas.clientWidth * k)), h = Math.max(1, Math.round(canvas.clientHeight * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; cam = null; }
    if (!paused && !matchMedia('(orientation: portrait) and (pointer: coarse)').matches) {
      for (acc += dt; acc >= STEP; acc -= STEP) {
        if (!world.over) world.update();
        for (const e of world.events.splice(0)) {
          addFx(fx, e);
          if (e.type === 'death' || (e.type === 'burst' && e.size > 15)) shake = 6;
        }
        fx = stepFx(fx, STEP); shake *= .9;
      }
    }
    const alive = world.fighters().filter(f => f.hp > 0);
    const goal = locked || !alive.length ? { x: world.arena.w / 2, y: world.arena.h / 2, zoom: Math.min(w / world.arena.w, h / world.arena.h) } : fitCamera(alive, w, h, world.arena);
    cam ??= goal;
    for (const k in cam) cam[k] += (goal[k] - cam[k]) * Math.min(1, dt * 4);
    draw(ctx, world, fx, cam, shake);
    if (world.over) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#17132bdd'; ctx.fillRect(0, h * .4, w, h * .2);
      ctx.fillStyle = '#ffc247'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(h * .09)}px 'Pixelify Sans', monospace`;
      ctx.fillText(alive[0] ? `🏆 Победил ${alive[0].def.name}` : 'Ничья', w / 2, h / 2, w * .95);
    }
    const text = world.fighters().map(f => `${f.def.name}: ${Math.ceil(f.hp)} HP, ${f.error ? 'ошибка: ' + f.error : [f.state, ...Object.keys(f.status)].join(', ')}`).join('\n')
      + (world.over ? `\nПобедитель: ${alive[0]?.def.name ?? 'ничья'}` : '');
    if (hud.textContent !== text) hud.textContent = text;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
});
