import { drawSprite } from './pixel.js';

const KNIGHT = ['....rr......','...ssss.....','..sddds...w.','..ssss....w.','.cssssc...w.','ccsggsscssw.','cc.ssss...h.','c..s..s.....','...s..s.....','..dd..dd....'];
const MAGE = ['.....p......','....ppp.....','...ppppp....','..ppppppp...','....kkk..o..','...pppppkb..','..pppgppkb..','...ppppp.b..','..ppppppp...','..pp...pp...'];
const PAL = { r:'#e0475b', s:'#aeb8d0', d:'#2a2440', w:'#f2f6ff', c:'#a8324a', g:'#ffc247', h:'#7a4a2a', p:'#6b4fd1', k:'#e8b48c', o:'#5ce1e6', b:'#7a4a2a' };

export function createBackground(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, stars = [], sparks = [];
  function resize() {
    const s = Math.max(2, Math.floor(Math.min(innerWidth, innerHeight) / 180));
    W = canvas.width = Math.ceil(innerWidth / s);
    H = canvas.height = Math.ceil(innerHeight / s);
    canvas.style.width = W * s + 'px'; canvas.style.height = H * s + 'px';
    ctx.imageSmoothingEnabled = false;
    stars = Array.from({ length: W * H / 350 | 0 }, () => [Math.random() * W | 0, Math.random() * H * .6 | 0, Math.random() * 6]);
  }
  const rect = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); };
  function frame(ms) {
    const t = ms / 1000, floor = H * .78 | 0;
    rect('#17132b', 0, 0, W, H);
    stars.forEach(([x, y, p]) => Math.sin(t * 2 + p) > -.6 && rect('#cfd6ff', x, y, 1, 1));
    for (let x = 0; x < W; x += 2) {
      const h = 22 + Math.sin(x * .045) * 12 + Math.sin(x * .13) * 5;
      rect('#2b2350', x, floor - h, 2, h);
    }
    rect('#4a4466', 0, floor, W, H - floor);
    for (let y = floor, r = 0; y < H; y += 8, r++)
      for (let x = -(r % 2) * 8; x < W; x += 16) { rect('#332e4d', x, y, 16, 1); rect('#332e4d', x, y, 1, 8); }
    for (const x of [W * .06 | 0, W * .94 | 0]) {
      rect('#7a4a2a', x, floor - 14, 2, 14);
      if (Math.random() < .3) sparks.push({ x: x + Math.random() * 2, y: floor - 15, life: 1 });
      rect('#ffc247', x - 1, floor - 17 - (Math.sin(t * 12 + x) > 0), 4, 4);
    }
    sparks = sparks.filter(p => (p.life -= .025) > 0);
    sparks.forEach(p => { p.y -= .4; p.x += Math.random() - .5; rect(p.life > .5 ? '#ffc247' : '#e0475b', p.x, p.y, 1, 1); });
    const bob = Math.sin(t * 3) > 0 ? 1 : 0;
    drawSprite(ctx, KNIGHT, PAL, W * .16 | 0, floor - 10 + bob);
    drawSprite(ctx, MAGE, PAL, W * .78 | 0, floor - 9 - bob, true);
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
}
