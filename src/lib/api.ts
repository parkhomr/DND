import { GAME_PROTOCOL } from './protocol';
// HTTP LAN origins may lack randomUUID, but still support getRandomValues.
export function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    headers: {
      'X-Realms-Protocol': GAME_PROTOCOL,
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  const data = await response
    .json()
    .catch(() => ({ error: 'Сервер недоступен. Проверьте, запущена ли игра.' }));
  if (!response.ok) throw new Error(data.error || 'Не удалось выполнить действие.');
  return data as T;
}
export const post = <T>(path: string, data: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(data) });
