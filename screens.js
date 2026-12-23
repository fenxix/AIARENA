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
    ui.replaceChildren(panel);
    ui.classList.remove('fade');
    panel.querySelector('button')?.focus();
  }, 250);
}
export function button(label, onClick) {
  const b = document.createElement('button');
  b.textContent = label; b.onclick = onClick;
  return b;
}
