// Категории и единые пиктограммы: одинаковый тип способности — одинаковая иконка
export const CATS = { ult: ['Ульта'], damage: ['Урон'], control: ['Контроль'], support: ['Защита и помощь'], dash: ['Рывок'] };
const ICONS = {
  sword: ['#8e2c40', 'M4 4l12 12M20 4L8 16M13 18l5-5M6 13l5 5M17 17l3 3M7 17l-3 3'],
  fire: ['#a84a16', 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3 3 1-2 0-5 0-8z'],
  ice: ['#1d6f96', 'M12 3v18M4 7.5l16 9M20 7.5L4 16.5M9 4l3 3 3-3M9 20l3-3 3 3'],
  poison: ['#3f7a22', 'M12 3c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 2-6 6-12zM10 14v2M13 17h2'],
  shield: ['#1f5f8a', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'],
  heal: ['#1f7a5a', 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z'],
  portal: ['#5b2f9c', 'M12 3c-8 0-8 18 0 18s8-18 0-18zM12 7c-4 0-4 10 0 10s4-10 0-10z'],
  dash: ['#8a6a10', 'M13 2L5 13h6l-1 9 9-12h-6z'],
  summon: ['#3d3a8c', 'M10 4h4v4h-4zM4 10h3v3H4zM17 10h3v3h-3zM7 21v-4l3-4h4l3 4v4'],
  control: ['#6b3fa0', 'M10 8H6l-3 4 3 4h4M14 8h4l3 4-3 4h-4M8 12h8'],
  buff: ['#8a3a6a', 'M5 12l7-7 7 7M5 19l7-7 7 7'],
  dodge: ['#3a3263', 'M4 6l6 6-6 6M13 6l6 6-6 6']
};
export function kind(a, id) {
  const t = a.info?.type || '', ops = a.ops || [], text = `${id} ${a.name || ''} ${a.description || ''}`.toLowerCase();
  const has = (re, ...list) => re.test(text) || list.some(o => ops.includes(o));
  if (t === 'heal' || ops.includes('heal')) return 'heal';
  if (has(/портал|телепорт|portal|blink/, 'teleport')) return 'portal';
  if (t === 'gap' || t === 'escape' || has(/рывок|dash|charge/, 'dash')) return 'dash';
  if (/defend|block/.test(t) || has(/(^|[^а-яё])щит|shield/, 'barrier')) return 'shield';
  if (has(/огн|плам|fire|flame|burn|meteor|метеор/)) return 'fire';
  if (has(/(^|[^а-яё])(л[её]д|мороз|стуж)|\bice|frost|freez/)) return 'ice';
  if (has(/(^|[^а-яё])(яд(?!р)|отрав)|poison|toxi|venom/)) return 'poison';
  if (t === 'summon' || ops.includes('summon')) return 'summon';
  return t === 'control' ? 'control' : t === 'buff' ? 'buff' : 'sword';
}
export function iconOf(name) {
  const [color, path] = ICONS[name];
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 30 30" width="64" height="64"><rect x="-3" y="-3" width="30" height="30" fill="${color}"/><path d="${path}" fill="none" stroke="#fff2d0" stroke-width="2" stroke-linecap="square"/></svg>`)}`;
}
export const iconUrl = (def, id) => iconOf(kind(def.abilities[id], id));
export function category(a) {
  if (CATS[a.category]) return a.category;
  const t = a.info?.type || '';
  return /mobil|dash|move|escape|engage/.test(t) ? 'dash' : /control|debuff|stun|slow|trap/.test(t) ? 'control' : /def|heal|buff|shield|summon|support/.test(t) ? 'support' : 'damage';
}
export function skillRow(def, id) {
  const a = def.abilities[id], row = document.createElement('div'), img = new Image(), text = document.createElement('p');
  row.className = 'skill'; img.src = iconUrl(def, id); img.alt = '';
  text.textContent = `${a.name || id} · ${CATS[category(a)][0]} · ${a.cooldown} с\n${a.description || ''}`;
  row.append(img, text);
  return row;
}
export const ordered = def => Object.keys(def.abilities).sort((p, q) => Object.keys(CATS).indexOf(category(def.abilities[p])) - Object.keys(CATS).indexOf(category(def.abilities[q])));
