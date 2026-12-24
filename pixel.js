export function drawSprite(ctx, rows, pal, x, y, flip = false) {
  rows.forEach((row, j) => [...row].forEach((c, i) => {
    if (!pal[c]) return;
    ctx.fillStyle = pal[c];
    ctx.fillRect(x + (flip ? row.length - 1 - i : i), y + j, 1, 1);
  }));
}

const G = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  N: ['10001','11001','11001','10101','10011','10011','10001']
};

export function makeLogo() {
  const text = 'AI ARENA', c = document.createElement('canvas');
  c.width = text.length * 6; c.height = 9; c.className = 'logo';
  c.setAttribute('aria-label', text);
  const x = c.getContext('2d');
  [...text].forEach((ch, n) => G[ch]?.forEach((row, j) => [...row].forEach((bit, i) => {
    if (bit !== '1') return;
    x.fillStyle = '#8a2f5a'; x.fillRect(n * 6 + i + 1, j + 2, 1, 1);
    x.fillStyle = j < 3 ? '#fff1b8' : '#ffc247'; x.fillRect(n * 6 + i, j + 1, 1, 1);
  })));
  return c;
}

export function logoImage() {
  const img = Object.assign(new Image(), { src: './logo.webp', alt: 'AI ARENA', className: 'logo' });
  img.onerror = () => img.replaceWith(makeLogo());
  return img;
}
