const ui = document.getElementById('ui');
const screens = {};
export const register = (name, render) => (screens[name] = render);
export function go(name, data) {
  ui.classList.add('fade');
  clearTimeout(go.timer);
  go.timer = setTimeout(() => {
    const panel = document.createElement('section');
    panel.className = 'panel';
    screens[name](panel, data);
    const title = { fighters: 'Коллекция', creator: 'Промпт', profile: 'Профиль', settings: 'Настройки', play: 'Играть', bot: 'Бой с ботом', room: 'Комната' }[name];
    if (title) panel.prepend(Object.assign(document.createElement('h1'), { textContent: title }));
    ui.replaceChildren(panel);
    ui.classList.remove('fade');
    panel.querySelector('button')?.focus();
  }, 250);
}
export function button(label, onClick) {
  const b = document.createElement('button');
  b.textContent = label; b.onclick = onClick;
  if (/^(Выйти|В меню|Покинуть|Закрыть)/.test(label)) b.className = 'exit';
  return b;
}
