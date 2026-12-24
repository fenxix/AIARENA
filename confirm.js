import { supabase } from './supabase-client.js';

const $ = id => document.getElementById(id);
const root = $('confirm');

// Параметры читаем ДО создания клиента: он сам забирает токены из адреса
const params = new URLSearchParams(location.search);
new URLSearchParams(location.hash.slice(1)).forEach((v, k) => params.set(k, v));

async function verify() {
  // Ошибочную ссылку клиенту не отдаём, чтобы она не сбросила уже сохранённую сессию
  if (params.has('error') || params.has('error_code') || params.has('error_description')) throw fail(params.get('error_code'));
  const sb = await supabase();
  const { error: initError } = await sb.auth.initialize(); // обрабатывает #access_token и #error
  if (params.has('token_hash')) {
    const { error } = await sb.auth.verifyOtp({ token_hash: params.get('token_hash'), type: params.get('type') || 'email' });
    if (error) throw fail(error.code, error);
  } else if (params.has('access_token') && initError) throw fail(initError.code, initError);
  else if (params.has('code')) throw fail('unsupported');

  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw fail();
  // Спрашиваем сервер, а не доверяем адресу страницы или localStorage
  const { data, error } = await sb.auth.getUser();
  if (error) throw fail(error.code, error);
  if (!data.user?.email_confirmed_at) throw fail();
}

function fail(code, cause) {
  if (cause && (cause.status === 0 || cause.name === 'AuthRetryableFetchError')) return cause;
  const e = new Error(code === 'otp_expired'
    ? 'Ссылка устарела или уже использована. Если почта уже подтверждена, просто войди.'
    : 'Не удалось подтвердить почту по этой ссылке. Попробуй войти или открой самое новое письмо.');
  e.invalidLink = true;
  return e;
}

function show(state, title, text, label, action) {
  root.dataset.state = state;
  $('title').textContent = title;
  $('text').textContent = text;
  $('bar').hidden = true;
  $('badge').hidden = state !== 'success';
  const button = $('action');
  button.textContent = label;
  button.onclick = action;
  button.hidden = false;
  button.focus({ preventScroll: true });
}

const home = hash => () => location.assign(new URL('./' + hash, location.href));
const clean = () => history.replaceState(null, '', location.pathname);

function portal() {
  const ctx = $('portal').getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sparks = Array.from({ length: 36 }, (_, i) => ({ a: i * 2.4, r: 12 + (i * 37) % 36, v: .2 + (i % 5) * .08 }));
  const colors = { loading: ['#4c1d95', '#8b5cf6', '#c4b5fd'], success: ['#1e3a8a', '#5ce1e6', '#f2e9d0'], error: ['#4a1030', '#ff5478', '#ffc2cf'] };
  const dot = (x, y, s, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), s, s); };
  const draw = ms => {
    const t = still ? 0 : ms / 1000, state = root.dataset.state, [dark, main, light] = colors[state];
    ctx.clearRect(0, 0, 96, 96);
    // вихрь внутри портала
    for (let y = 20; y < 76; y += 2) for (let x = 20; x < 76; x += 2) {
      const d = Math.hypot(x - 47, y - 47);
      if (d < 27) dot(x, y, 2, Math.sin(Math.atan2(y - 47, x - 47) * 3 + d / 3 - t * 3) > .3 ? main : dark);
    }
    // каменное кольцо; при ошибке оно расколото
    for (let i = 0; i < 32; i++) {
      if (state === 'error' && i % 8 === 5) continue;
      const a = i / 32 * Math.PI * 2;
      dot(45 + Math.cos(a) * 31, 45 + Math.sin(a) * 31, 5, (i + Math.floor(t * 8)) % 8 ? '#4a4466' : light);
    }
    for (const s of sparks) {
      const r = 12 + (s.r + t * s.v * 14) % 36, a = s.a + t * s.v;
      dot(47 + Math.cos(a) * r, 47 + Math.sin(a) * r, 1, light);
    }
    // знак в центре
    if (state === 'success') for (const [x, y] of [[36, 46], [40, 50], [44, 54], [48, 50], [52, 46], [56, 42]]) dot(x, y, 5, '#f2e9d0');
    if (state === 'error') for (let i = -10; i <= 10; i += 4) { dot(45 + i, 45 + i, 5, '#f2e9d0'); dot(45 + i, 45 - i, 5, '#f2e9d0'); }
    if (!still) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  return () => still && requestAnimationFrame(draw);
}

const redraw = portal();
const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Сервер не отвечает')), 15000));
try {
  await Promise.race([verify(), timeout]);
  clean();
  show('success', 'ПОЧТА ПОДТВЕРЖДЕНА', 'Твой аккаунт готов к бою. Добро пожаловать в AIARENA', 'В ИГРУ', home(''));
} catch (e) {
  console.warn(e);
  if (e.invalidLink) {
    clean();
    show('error', 'ССЫЛКА НЕДЕЙСТВИТЕЛЬНА', e.message, 'КО ВХОДУ', home('#login'));
  } else {
    // сбой сети: ссылку в адресе сохраняем, чтобы можно было повторить
    show('error', 'НЕТ СВЯЗИ', 'Проверь интернет и повтори попытку.', 'ПОВТОРИТЬ', () => location.reload());
  }
}
redraw();
