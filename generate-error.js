// Превращает ошибку supabase.functions.invoke в понятное сообщение
export async function generateError(error) {
  if (error.name === 'FunctionsFetchError') {
    if (/abort|timeout/i.test(error.context?.name)) return 'Превышено время ожидания ответа генератора';
    return 'Функция генерации недоступна: нет связи с сервером или функция generate не развёрнута';
  }
  const status = error.context?.status;
  const body = await error.context?.json?.().catch(() => null);
  if (body?.code && body?.error) return body.error;
  if (status === 401) return 'Не выполнен вход. Выйди из аккаунта и войди снова';
  if (status === 404) return 'Функция генерации недоступна: generate не развёрнута в Supabase';
  if (status === 504 || status === 546) return 'Превышено время ожидания ответа генератора';
  return `Функция генерации недоступна (код ${status ?? 'неизвестен'}): ${body?.error || body?.message || body?.msg || error.message}`;
}
