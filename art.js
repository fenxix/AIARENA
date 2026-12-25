// SVG-графика: очистка, анимация по частям, ZIP (без зависимостей)
const TAGS = 'svg g path rect circle ellipse polygon polyline line defs linearGradient radialGradient stop'.split(' ');
const ATTRS = 'xmlns viewBox id d x y x1 y1 x2 y2 cx cy r rx ry width height points fill stroke stroke-width stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity transform offset stop-color stop-opacity gradientUnits gradientTransform fill-rule'.split(' ');
export function cleanSvg(text) {
  if (typeof text !== 'string' || text.length > 100000) throw new Error('character.svg: пусто или больше 100 КБ');
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), root = doc.documentElement;
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('character.svg повреждён');
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!TAGS.includes(el.localName)) { el.remove(); continue; }
    for (const a of [...el.attributes]) if (!ATTRS.includes(a.name) || /url\((?!#[\w-]+\))|javascript:/i.test(a.value)) el.removeAttribute(a.name);
  }
  root.setAttribute('viewBox', '0 0 96 96'); root.setAttribute('width', 96); root.setAttribute('height', 96);
  if (!root.querySelector('path,rect,circle,ellipse,polygon')) throw new Error('character.svg без графики');
  return new XMLSerializer().serializeToString(root);
}

// Каждая группа верхнего уровня становится отдельным слоем
export function makeArt(source, anim = {}) {
  const svg = cleanSvg(source), root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const groups = [...root.children].filter(e => e.localName !== 'defs');
  const art = { type: String(anim.type || 'biped'), layers: [] };
  art.ready = Promise.all(groups.map((g, i) => {
    const copy = root.cloneNode(true);
    [...copy.children].filter(e => e.localName !== 'defs').forEach((e, n) => n !== i && e.remove());
    const info = (Array.isArray(anim.parts) && anim.parts.find(p => p.id === g.id)) || {};
    const img = new Image();
    art.layers[i] = { img, role: info.role || 'body', pivot: [+info.pivot?.[0] || 48, +info.pivot?.[1] || 60] };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    return img.decode();
  }));
  art.ready.catch(() => {});
  return art;
}

// Ноги персонажа в точке (0, 3); размер только визуальный, хитбокс не меняется
export function drawArt(ctx, art, state = 'idle', t = 0, size = 32) {
  const move = state === 'walk' || state === 'run', speed = state === 'run' ? 14 : 8, s = Math.sin(t * (move ? speed : 3));
  ctx.save(); ctx.translate(0, 3); ctx.scale(size / 96, size / 96);
  if (state === 'attack') ctx.translate(Math.sin(Math.min(1, t * 6) * Math.PI) * 14, 0);
  if (state === 'hit') ctx.translate(Math.sin(t * 60) * 5, 0);
  const k = state === 'cast' ? 1 + Math.abs(Math.sin(t * 9)) * .12 : 1;
  if (art.type === 'slime') ctx.scale(k * (1 + s * .12), k * (1 - s * .12));
  else ctx.scale(k, k);
  if (art.type === 'fly') ctx.translate(0, Math.sin(t * 4) * 6 - 6);
  else if (move && art.type !== 'snake') ctx.translate(0, -Math.abs(s) * 3);
  ctx.translate(-48, -90); // точка ног картинки 96×96 — в начало координат
  const count = {};
  for (const { img, role, pivot: [px, py] } of art.layers) {
    if (!img.complete || !img.naturalWidth) continue;
    const i = count[role] = (count[role] ?? -1) + 1, side = i % 2 ? -1 : 1;
    let angle = 0, dy = 0;
    if (role === 'leg' && move) angle = s * side * .4;
    if (role === 'wing') angle = Math.sin(t * 12) * side * .5;
    if (role === 'tail') angle = Math.sin(t * 4) * .22;
    if (role === 'head') dy = Math.sin(t * 3) * 1.5;
    if (role === 'arm') angle = state === 'attack' ? -1.3 + Math.min(1, t * 7) * 2 : Math.sin(t * 3) * .08;
    if (role === 'segment') dy = Math.sin(t * (move ? 9 : 3) - i * .9) * 4;
    ctx.save(); ctx.translate(px, py + dy); ctx.rotate(angle); ctx.drawImage(img, -px, -py, 96, 96); ctx.restore();
  }
  ctx.restore();
}

// ZIP без сжатия, все файлы в корне
const crc = bytes => { let c = ~0; for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
export function zip(files) {
  const out = [], dir = []; let offset = 0;
  const head = (size, fields) => { const b = new Uint8Array(size), v = new DataView(b.buffer); fields.forEach(([o, n, val]) => (n === 2 ? v.setUint16(o, val, true) : v.setUint32(o, val, true))); return b; };
  for (const [name, content] of Object.entries(files)) {
    const n = new TextEncoder().encode(name), d = typeof content === 'string' ? new TextEncoder().encode(content) : content, c = crc(d);
    out.push(head(30, [[0, 4, 0x04034b50], [4, 2, 20], [14, 4, c], [18, 4, d.length], [22, 4, d.length], [26, 2, n.length]]), n, d);
    dir.push(head(46, [[0, 4, 0x02014b50], [6, 2, 20], [16, 4, c], [20, 4, d.length], [24, 4, d.length], [28, 2, n.length], [42, 4, offset]]), n);
    offset += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, p) => s + p.length, 0), count = dir.length / 2;
  return new Blob([...out, ...dir, head(22, [[0, 4, 0x06054b50], [8, 2, count], [10, 2, count], [12, 4, size], [16, 4, offset]])], { type: 'application/zip' });
}

