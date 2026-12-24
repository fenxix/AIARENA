import { drawAim } from './aim.js';
import { iconUrl, iconOf } from './skills.js';
import { skillMenu, ending, paint } from './matchui.js';
import { register, go, button } from './screens.js';
import { supabase } from './supabase-client.js';
import { World, STEP } from './engine.js';
import { FIGHTERS, ARENAS, setup } from './fighters.js';
import { addFx, stepFx, draw } from './view.js';
import { build } from './pack.js';
import { loadCollection } from './collection.js';
import { control, press, slots } from './manual.js';
import { createControls } from './controls.js';
import { snapshot, mirror } from './snapshot.js';

const make = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const field = (placeholder, type = 'text') => make('input', { placeholder, type });
let sb, recovery = false, room = null;
async function client() {
  const c = await supabase();
  if (sb) return sb;
  sb = c;
  sb.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY') { recovery = true; go('profile'); } });
  return sb;
}
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const user = async () => (await (await client()).auth.getSession()).data.session?.user;
if (location.hash.includes('type=recovery')) client().catch(() => {});

function screen(el, render) {
  const status = make('p'), body = make('div', { className: 'form' });
  const act = (label, fn) => button(label, async () => { status.textContent = '…'; try { await fn(); if (status.textContent === '…') status.textContent = ''; } catch (e) { status.textContent = e.message; } });
  el.append(body, status, button('В меню', () => go('menu')));
  render(body, act, status).catch(e => (status.textContent = e.message));
}

register('profile', el => screen(el, async (body, act, status) => {
  const me = await user();
  if (recovery) {
    const pass = field('Новый пароль', 'password');
    return body.append(pass, act('Сохранить пароль', async () => { ok(await sb.auth.updateUser({ password: pass.value })); recovery = false; go('profile'); }));
  }
  if (!me) {
    const mail = field('Email', 'email'), pass = field('Пароль (от 6 знаков)', 'password'), creds = () => ({ email: mail.value.trim(), password: pass.value });
    return body.append(mail, pass,
      act('Войти', async () => { ok(await sb.auth.signInWithPassword(creds())); go('profile'); }),
      act('Зарегистрироваться', async () => { const d = ok(await sb.auth.signUp({ ...creds(), options: { emailRedirectTo: new URL('confirm.html', location.href).href } })); if (d.session) go('profile'); else status.textContent = 'Подтвердите email по ссылке из письма, затем войдите'; }),
      act('Забыли пароль?', async () => { ok(await sb.auth.resetPasswordForEmail(mail.value.trim(), { redirectTo: location.href.split('#')[0] })); status.textContent = 'Письмо отправлено'; }));
  }
  const nick = field('Никнейм');
  nick.value = ok(await sb.from('profiles').select('nickname').eq('id', me.id).maybeSingle())?.nickname || '';
  body.append(make('p', { textContent: me.email }), nick,
    act('Сохранить никнейм', async () => { ok(await sb.from('profiles').upsert({ id: me.id, nickname: nick.value.trim() })); status.textContent = 'Сохранено'; }),
    act('Выйти', async () => { ok(await sb.auth.signOut()); go('profile'); }));
}));

register('play', el => screen(el, async (body, act) => {
  body.append(button('Я против бота', () => go('bot')), button('Бой ботов (офлайн)', () => go('battle')));
  if (!await user()) return body.append(button('Войти в аккаунт', () => go('profile')));
  const code = Object.assign(field('Код из 6 цифр'), { inputMode: 'numeric', maxLength: 6 });
  const enter = async (fn, args) => { room = ok(await sb.rpc(fn, args)); go('room'); };
  body.append(act('Создать комнату', () => enter('create_room')), code, act('Подключиться', () => enter('join_room', { p_code: code.value.trim() })));
}));

// Бой против бота: без интернета и аккаунта. Ботом управляет ИИ движка
let lastBot = {};
register('bot', el => screen(el, async (body, act) => {
  const items = await loadCollection().catch(() => []);
  const fighterSelect = value => {
    const s = make('select');
    s.append(...Object.entries(FIGHTERS).filter(([k]) => !k.startsWith('u:')).map(([k, f]) => new Option(f.name, k)), ...items.map(i => new Option(i.manifest.name, 'u:' + i.id)));
    if ([...s.options].some(o => o.value === value)) s.value = value;
    return s;
  };
  const mine = fighterSelect(lastBot.mine), foe = fighterSelect(lastBot.foe), arena = make('select'), mode = make('select'), extra = [fighterSelect('assassin'), fighterSelect('golem')];
  mode.append(new Option('1 бот', '1'), new Option('3 бота против тебя', 'team'), new Option('3 бота, каждый сам за себя', 'ffa'));
  mode.value = lastBot.mode || '1';
  const more = make('div', { className: 'form' }, [make('label', { textContent: 'Ещё два бота' }), ...extra]);
  mode.onchange = () => (more.hidden = mode.value === '1'); mode.onchange();
  arena.append(...Object.entries(ARENAS).map(([k, a]) => new Option(a.name, k)));
  if (lastBot.arena) arena.value = lastBot.arena;
  const defOf = key => { const i = items.find(x => 'u:' + x.id === key); return i ? build({ manifest: i.manifest, data: i.data }) : FIGHTERS[key]; };
  body.append(make('label', { textContent: 'Твой боец' }), mine, make('label', { textContent: 'Боец бота' }), foe, make('label', { textContent: 'Противники' }), mode, more, make('label', { textContent: 'Арена' }), arena,
    act('В бой', async () => {
      const keys = [mine.value, foe.value, ...(mode.value === '1' ? [] : extra.map(s => s.value))];
      const defs = keys.map(defOf);
      if (defs.some(d => !d)) throw new Error('Не удалось загрузить бойца');
      lastBot = { mine: mine.value, foe: foe.value, arena: arena.value, mode: mode.value };
      const run = () => { const game = startMatch(el, { match: Date.now(), arena: arena.value, defs, isHost: true, bot: true, send: () => {}, teams: mode.value === 'team', exit: () => { game.end(); go('bot'); }, again: () => { game.end(); run(); } }); };
      run();
    }));
}));

register('room', el => screen(el, async (body, act, status) => {
  const me = await user(), isHost = room.host === me.id, id = room.id;
  const nick = ok(await sb.from('profiles').select('nickname').eq('id', me.id).maybeSingle())?.nickname || 'Игрок';
  const items = await loadCollection().catch(() => []);
  const choice = make('select'), arena = make('select', { hidden: !isHost });
  choice.append(...Object.entries(FIGHTERS).map(([k, f]) => new Option(f.name, k)));
  arena.append(...Object.entries(ARENAS).map(([k, a]) => new Option(a.name, k)));
  const myPick = () => { const item = items.find(i => 'u:' + i.id === choice.value); return item ? { pack: { manifest: item.manifest, data: item.data } } : { key: choice.value }; };
  const foeLine = make('p', { textContent: 'Ждём второго игрока…' });
  let foe = null, game = null, seq = 0;
  const channel = sb.channel('room:' + id, { config: { presence: { key: me.id } } });
  const send = (event, payload) => channel.send({ type: 'broadcast', event, payload });
  const hello = () => send('hello', { nick, pick: myPick(), host: isHost });
  const leave = () => { sb.removeChannel(channel); sb.rpc('leave_room', { p_id: id }).then(() => {}); game?.end(); removeEventListener('pagehide', leave); clearInterval(watch); };
  const watch = setInterval(() => { if (!el.isConnected && !game?.alive()) leave(); }, 500);
  addEventListener('pagehide', leave);
  const defOf = pick => pick.pack ? build(pick.pack) : FIGHTERS[pick.key];
  function start(cfg) {
    const defs = cfg.picks.map(defOf);
    if (defs.some(d => !d)) throw new Error('Не удалось загрузить бойца');
    game = startMatch(el, { ...cfg, defs, isHost, send, exit: () => { leave(); game = null; go('play'); } });
  }
  const startBtn = act('Начать матч', async () => {
    if (!foe) throw new Error('Нет второго игрока');
    const cfg = { match: Date.now(), arena: arena.value, picks: [myPick(), foe.pick] };
    start(cfg); await send('start', cfg);
  });
  startBtn.hidden = !isHost;
  channel.on('broadcast', { event: 'hello' }, ({ payload }) => {
    if (payload.host === isHost) return;
    const first = !foe; foe = payload;
    foeLine.textContent = `Соперник: ${String(foe.nick).slice(0, 20)}, боец: ${foe.pick.pack?.manifest.name ?? FIGHTERS[foe.pick.key]?.name}`;
    if (first) hello();
  }).on('broadcast', { event: 'start' }, ({ payload }) => { if (!isHost) try { start(payload); } catch (e) { status.textContent = e.message; } })
    .on('broadcast', { event: 'input' }, ({ payload }) => isHost && game?.input(payload))
    .on('broadcast', { event: 'state' }, ({ payload }) => !isHost && game?.state(payload))
    .on('presence', { event: 'leave' }, ({ key }) => { if (key === me.id) return; foe = null; foeLine.textContent = 'Соперник отключился'; game?.lost(); })
    .subscribe(async s => { if (s === 'SUBSCRIBED') { await channel.track({}); hello(); } else if (s === 'CHANNEL_ERROR') status.textContent = 'Ошибка Realtime'; });
  choice.onchange = hello;
  body.append(make('p', { textContent: `Код комнаты: ${room.code}` }), button('Скопировать код', () => navigator.clipboard.writeText(room.code)), foeLine, choice, arena, startBtn, button('Покинуть комнату', () => { leave(); go('play'); }));
}));

export function startMatch(el, { match, arena, defs, isHost, send, exit, bot, teams, again }) {
  const mine = isHost ? 0 : 1, canvas = make('canvas', { className: 'field' }), ctx = canvas.getContext('2d');
  const hud = make('p', { className: 'hud' }), quit = button('', () => skillMenu(box, defs[mine], exit));
  quit.className = 'burger'; quit.ariaLabel = 'Меню'; quit.append(make('i'), make('i'), make('i'));
  let shown = '';
  const box = make('div', { className: 'match' }, [canvas, hud, quit]);
  document.body.append(box);
  let world, me, fx = [], events = [], cam, last, acc = 0, seq = 0, got = 0, sent = 0, heard = performance.now(), dead = false, result = null, ended = false;
  if (isHost) {
    const ids = defs.map((d, i) => { FIGHTERS['_p' + i] = d; return '_p' + i; });
    world = new World(ARENAS[arena], match % 2147483646 + 1); setup(world, ids);
    if (teams) world.fighters().slice(1).forEach(f => { f.team = 1; f.hp = Math.round(f.def.hp * .6); });
    ids.forEach(id => delete FIGHTERS[id]);
    me = world.fighters()[0]; (bot ? [me] : world.fighters()).forEach(control);
  } else world = mirror(ARENAS[arena], defs);
  const command = cmd => { if (isHost) press(world, me, cmd); else send('input', { match, seq: ++seq, cmd }); };
  const toDir = e => {
    const f = world.fighters()[mine], b = canvas.getBoundingClientRect(), k = canvas.width / b.width;
    if (!f || !cam) return null;
    return { x: ((e.clientX - b.left) * k - canvas.width / 2) / cam.zoom + cam.x - f.x, y: ((e.clientY - b.top) * k - canvas.height / 2) / cam.zoom + cam.y - f.y };
  };
  const pad = createControls(box, canvas, toDir, command);
  function frame(ms) {
    if (dead) return;
    const dt = Math.min(.25, (ms - (last ?? ms)) / 1000); last = ms;
    const k = devicePixelRatio || 1, w = Math.round(canvas.clientWidth * k) || 1, h = Math.round(canvas.clientHeight * k) || 1;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const { mx, my, aim, held } = pad.state;
    if (isHost) {
      me.input = { mx, my };
      for (acc += bot && box.querySelector('dialog[open]') && !ended ? 0 : dt; acc >= STEP; acc -= STEP) {
        if (!world.over) world.update();
        for (const e of world.events.splice(0)) { addFx(fx, e); if (e.type !== 'trail' && e.type !== 'aura' || world.time % .2 < STEP) events.push(e); }
        fx = stepFx(fx, STEP);
      }
      if (world.over) result ??= { winner: world.fighters().find(f => f.hp > 0)?.team ?? -1 };
      if (ms - sent > 66) { sent = ms; send('state', { match, seq: ++seq, ...snapshot(world, events.splice(0).slice(-60)), result }); }
    } else {
      if (ms - sent > 66) { sent = ms; send('input', { match, seq: ++seq, move: { mx, my } }); }
      world.step(dt); fx = stepFx(fx, dt);
      if (!result && performance.now() - heard > 5000) hud.textContent = 'Нет связи с хостом…';
    }
    const f = world.fighters()[mine];
    if (f) {
      const living = world.fighters().filter(o => o.hp > 0 && o !== f);
      const foe = living.filter(o => o.team !== f.team).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0];
      const view = f.hp > 0 ? f : living[0] || f;
      const kind = result ? (result.winner < 0 ? 'draw' : result.winner === f.team ? 'win' : 'dead') : f.hp <= 0 ? 'dead-watch' : '';
      if (kind && kind !== shown && !(shown === 'dead-watch' && kind === 'dead-watch')) {
        shown = kind;
        setTimeout(() => { if (!dead && shown === kind) ending(box, kind, exit, result && again); }, 900);
      }
      cam = { x: view.x, y: view.y, zoom: Math.max(1, Math.round(Math.min(w / 220, h / 140))) };
      draw(ctx, world, fx, cam, 0);
      if (pad.state.slot) drawAim(ctx, f, cam, defs[mine], pad.state.slot, pad.state.aim, foe);
      const names = slots(defs[mine]), off = f.hp <= 0 || f.status.stun || result;
      for (const b of pad.pad.querySelectorAll('button')) {
        const s = b.dataset.s;
        if (s === 'dodge') { paint(b, iconOf('dodge'), f.dodgeCd, 2.5, off); continue; }
        const id = names[s], a = defs[mine].abilities[id];
        b.hidden = !a;
        if (!a) continue;
        b.ariaLabel = a.name || id;
        if (s === 'r') paint(b, iconUrl(defs[mine], id), 0, 1, off, false, Math.floor(f.ult || 0));
        else paint(b, iconUrl(defs[mine], id), f.cd?.[id], a.cooldown, off, f.energy < (a.cost || 0));
      }
      hud.textContent = result ? (result.winner < 0 ? 'Ничья' : result.winner === mine ? 'Победа!' : 'Поражение')
        : world.fighters().map((p, i) => `${i === mine ? 'Ты' : p.def.name}: ${Math.max(0, Math.ceil(p.hp))}`).join('  |  ');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    alive: () => !dead,
    input: m => {
      if (m.match !== match) return;
      const f = world.fighters()[1];
      if (m.cmd) press(world, f, m.cmd);
      else if (m.seq > got) { got = m.seq; const clamp = v => Math.max(-1, Math.min(1, +v || 0)); f.input = { mx: clamp(m.move.mx), my: clamp(m.move.my) }; }
    },
    state: s => { if (s.match !== match || s.seq <= got) return; got = s.seq; heard = performance.now(); world.apply(s); s.events.forEach(e => addFx(fx, e)); result = s.result; },
    lost: () => { if (!result) { dead = true; hud.textContent = 'Соперник отключился. Матч прерван.'; } },
    end: () => { dead = true; pad.destroy(); box.remove(); }
  };
}
