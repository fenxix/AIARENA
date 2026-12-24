// Категории, иконки и описания способностей
export const CATS = { ult: ['Ульта', '#c98a12'], damage: ['Урон', '#a8323e'], control: ['Контроль', '#6b3fa0'], support: ['Защита и помощь', '#1f7a5a'], dash: ['Рывок', '#1f5f9e'] };
const GLYPH = { ult: '7,1,2,14;1,7,14,2;4,4,8,8', damage: '11,2,3,3;9,4,3,3;7,6,3,3;5,8,3,3;3,9,5,5', control: '4,2,8,2;4,12,8,2;2,4,2,8;12,4,2,8;7,7,2,2', support: '3,2,10,7;4,9,8,3;6,12,4,2', dash: '2,4,5,2;2,10,5,2;8,3,3,10;11,5,2,6;13,7,2,2' };
export function category(a) {
  if (CATS[a.category]) return a.category;
  const t = a.info?.type || '';
  return /mobil|dash|move|escape|engage/.test(t) ? 'dash' : /control|debuff|stun|slow|trap/.test(t) ? 'control' : /def|heal|buff|shield|summon|support/.test(t) ? 'support' : 'damage';
}
const cache = new WeakMap();
export function iconUrl(def, id) {
  const a = def.abilities[id];
  if (cache.has(a)) return cache.get(a);
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d'), cat = category(a);
  x.fillStyle = CATS[cat][1]; x.fillRect(0, 0, 64, 64);
  const own = typeof a.icon === 'string' && a.icon;
  for (const block of (own || GLYPH[cat]).split(';').slice(0, 60)) {
    const p = block.split(','), color = own ? def.pal?.[p.shift()] : '#fff';
    const [px, py, w, h] = p.map(Number);
    x.fillStyle = color || '#fff'; x.fillRect(px * 4, py * 4, w * 4, h * 4);
  }
  cache.set(a, c.toDataURL());
  return cache.get(a);
}
export function skillRow(def, id) {
  const a = def.abilities[id], row = document.createElement('div'), img = new Image(), text = document.createElement('p');
  row.className = 'skill'; img.src = iconUrl(def, id); img.alt = '';
  text.textContent = `${a.name || id} · ${CATS[category(a)][0]} · ${a.cooldown} с\n${a.description || ''}`;
  row.append(img, text);
  return row;
}
export const ordered = def => Object.keys(def.abilities).sort((p, q) => Object.keys(CATS).indexOf(category(def.abilities[p])) - Object.keys(CATS).indexOf(category(def.abilities[q])));
