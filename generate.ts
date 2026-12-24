// Supabase Edge Function "generate". Секрет: GEMINI_API_KEY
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
    const key = Deno.env.get('GEMINI_API_KEY')?.trim();
    if (!key) return fail('NO_API_KEY', 'Не настроен API-ключ: добавь секрет GEMINI_API_KEY в Supabase', 500);

    let r: Response, data: any;
    try {
      r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent', { method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32000 } }),
        signal: AbortSignal.timeout(140000) });
      data = await r.json();
    } catch (e) {
      if ((e as Error).name === 'TimeoutError') return fail('TIMEOUT', 'Превышено время ожидания ответа ИИ', 504);
      if ((e as Error).name === 'SyntaxError') return fail('BAD_RESPONSE', 'Ошибка обработки ответа ИИ', 502);
      return fail('AI_CONNECTION', 'Ошибка подключения к AI API', 502);
    }
    if (!r.ok) {
      const detail = `${r.status}: ${data?.error?.message ?? 'без описания'}`;
      if (r.status === 401 || r.status === 403 || /API key/i.test(data?.error?.message ?? '')) return fail('BAD_API_KEY', `API-ключ не принят (${detail}). Проверь GEMINI_API_KEY`, 502);
      if (r.status === 429) return fail('AI_LIMIT', 'Превышен лимит запросов Gemini. Подожди и попробуй позже', 429);
      return fail('AI_ERROR', `Ошибка AI API (${detail})`, 502);
    }
    const answer = data.candidates?.[0];
    if (answer?.finishReason === 'MAX_TOKENS') return fail('BAD_RESPONSE', 'Ошибка обработки ответа: ИИ не успел дописать бойца. Попробуй ещё раз', 502);
    const text = (answer?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('');
    if (!text) return fail('BAD_RESPONSE', `Ошибка обработки ответа: ИИ вернул пустой ответ (${answer?.finishReason ?? data.promptFeedback?.blockReason ?? 'без причины'})`, 502);
    return send({ text });
  } catch (e) {
    return fail('INTERNAL', `Внутренняя ошибка функции generate: ${(e as Error).message}`, 500);
  }
});
