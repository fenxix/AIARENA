// Единственный клиент Supabase на всю игру
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

let pending;
export function supabase() {
  return pending ??= (async () => {
    if (!SUPABASE_URL.startsWith('https://')) throw new Error('Впишите ключи в supabase-config.js');
    if (!navigator.onLine) throw new Error('Нет соединения с интернетом');
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { realtime: { params: { eventsPerSecond: 40 } } });
  })().catch(e => { pending = undefined; throw e; });
}
