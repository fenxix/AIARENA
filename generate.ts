// Supabase Edge Function "generate". Секрет: ANTHROPIC_API_KEY
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { authorization: req.headers.get('authorization') ?? '', apikey: Deno.env.get('SUPABASE_ANON_KEY')! } });
  if (!user.ok) return send({ error: 'Войди в аккаунт, чтобы создавать бойцов' }, 401);
  const { prompt } = await req.json();
  if (typeof prompt !== 'string' || prompt.length > 20000) return send({ error: 'Слишком длинный запрос' }, 400);
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
    headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }) });
  const data = await r.json();
  if (!r.ok) return send({ error: data.error?.message ?? 'Ошибка ИИ' }, 502);
  return send({ text: data.content.map((c: { text?: string }) => c.text ?? '').join('') });
});
