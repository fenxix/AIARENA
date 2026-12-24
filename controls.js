// Два джойстика, кнопки и клавиатура. Каждый палец отслеживается отдельно (multitouch)
export function createControls(root, canvas, toWorldDir, send) {
  const state = { mx: 0, my: 0, aim: null, held: false }, keys = new Set(), stop = new AbortController(), signal = stop.signal;
  const pad = document.createElement('div');
  pad.className = 'pad';
  pad.innerHTML = '<div class="stick move"><i></i></div><div class="stick fire"><i></i></div><button data-s="q">Q</button><button data-s="e">E</button><button data-s="r">R</button><button data-s="1">1</button><button data-s="2">2</button><button data-s="3">3</button><button data-s="dodge" aria-label="Уклонение"></button>';
  root.append(pad);
  const use = slot => send({ slot, ax: state.aim?.x ?? 0, ay: state.aim?.y ?? 0 });
  function stick(el, move, end) {
    let id = null;
    const update = e => {
      const b = el.getBoundingClientRect(), R = b.width / 2;
      let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R;
      const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l;
      el.firstChild.style.transform = `translate(${x * R * .5}px,${y * R * .5}px)`;
      move(x, y);
    };
    const up = e => { if (e.pointerId !== id) return; id = null; el.firstChild.style.transform = ''; end(e.type === 'pointercancel'); };
    el.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); update(e); });
    el.addEventListener('pointermove', e => e.pointerId === id && update(e));
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  stick(pad.children[0], (x, y) => { const on = Math.hypot(x, y) > .15; state.mx = on ? x : 0; state.my = on ? y : 0; }, () => { state.mx = state.my = 0; });
  stick(pad.children[1], (x, y) => {
    const l = Math.hypot(x, y);
    state.held = true; state.slot = 'attack';
    // порог с запасом, чтобы дрожание пальца не переключало режим
    if (l > (state.aim ? .25 : .45)) state.aim = { x: x / l, y: y / l }; else state.aim = null;
  }, cancelled => { if (!cancelled) use('attack'); state.aim = null; state.held = false; state.slot = null; });
  // Нажал и отпустил — автоприцел; зажал и потянул — прицел вручную
  pad.querySelectorAll('button').forEach(b => {
    const slot = b.dataset.s;
    let id = null, from;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 150);
      if (slot === 'dodge') return use(slot);
      id = e.pointerId; from = [e.clientX, e.clientY]; b.setPointerCapture(id); state.slot = slot; state.aim = null;
    });
    b.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const x = e.clientX - from[0], y = e.clientY - from[1], l = Math.hypot(x, y);
      state.aim = l > 18 ? { x: x / l, y: y / l } : null;
    });
    const up = e => {
      if (e.pointerId !== id) return;
      id = null; if (e.type === 'pointerup') use(slot);
      state.slot = null; state.aim = null;
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  const codes = { KeyQ: 'q', KeyE: 'e', KeyR: 'r', Digit1: '1', Digit2: '2', Digit3: '3', Space: 'dodge' };
  const keyMove = () => { state.mx = keys.has('KeyD') - keys.has('KeyA'); state.my = keys.has('KeyS') - keys.has('KeyW'); };
  let mouse = null;
  const mouseCmd = slot => { const d = mouse && toWorldDir(mouse); send({ slot, ax: d?.x ?? 0, ay: d?.y ?? 0 }); };
  addEventListener('keydown', e => { if (codes[e.code]) { e.preventDefault(); if (!e.repeat) mouseCmd(codes[e.code]); } else if (/Key[WASD]/.test(e.code)) { keys.add(e.code); keyMove(); } }, { signal });
  addEventListener('keyup', e => { keys.delete(e.code); keyMove(); }, { signal });
  addEventListener('blur', () => { keys.clear(); keyMove(); }, { signal });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mouse = e; }, { signal });
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { mouse = e; mouseCmd('attack'); } }, { signal });
  return { state, pad, destroy: () => stop.abort() };
}
