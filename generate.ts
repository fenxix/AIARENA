// Supabase Edge Function "generate". Секрет: ANTHROPIC_API_KEY
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const fail = (code: string, error: string, status: number) => { console.error(code, status, error); return send({ code, error }, status); };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('BAD_REQUEST', 'Нужен POST-запрос', 405);
  try {
    const user = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { authorization: req.headers.get('authorization') ?? '', apikey: Deno.env.get('SUPABASE_ANON_KEY')! } });
    if (!user.ok) return fail('NOT_AUTHENTICATED', 'Не выполнен вход. Войди в аккаунт заново', 401);
    const body = await req.json().catch(() => null);
    const prompt = body?.prompt;
    if (typeof prompt !== 'string' || !prompt || prompt.length > 20000) return fail('BAD_REQUEST', 'Запрос пустой или слишком длинный', 400);
    const key = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
    if (!key) return fail('NO_API_KEY', 'Не настроен API-ключ: добавь секрет ANTHROPIC_API_KEY в Supabase', 500);

    let r: Response, data: any;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }),
        signal: AbortSignal.timeout(140000) });
      data = await r.json();
    } catch (e) {
      if ((e as Error).name === 'TimeoutError') return fail('TIMEOUT', 'Превышено время ожидания ответа ИИ', 504);
      if ((e as Error).name === 'SyntaxError') return fail('BAD_RESPONSE', 'Ошибка обработки ответа ИИ', 502);
      return fail('AI_CONNECTION', 'Ошибка подключения к AI API', 502);
    }
    if (!r.ok) {
      const detail = `${r.status}: ${data?.error?.message ?? 'без описания'}`;
      if (r.status === 401) return fail('BAD_API_KEY', `API-ключ не принят (${detail}). Проверь ANTHROPIC_API_KEY`, 502);
      return fail('AI_ERROR', `Ошибка AI API (${detail})`, 502);
    }
    if (data.stop_reason === 'max_tokens') return fail('BAD_RESPONSE', 'Ошибка обработки ответа: ИИ не успел дописать бойца. Попробуй ещё раз', 502);
    const text = (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
    if (!text) return fail('BAD_RESPONSE', `Ошибка обработки ответа: ИИ вернул пустой ответ (${data.stop_reason})`, 502);
    return send({ text });
  } catch (e) {
    return fail('INTERNAL', `Внутренняя ошибка функции generate: ${(e as Error).message}`, 500);
  }
});
