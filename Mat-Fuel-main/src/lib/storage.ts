// localStorage, wrapped so the app still works when storage is off (private mode, blocked, full).
const KEY = 'matfuel.v1';

export function load<T>(): T | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as T) : null; } catch { return null; }
}
export function save(value: unknown): void {
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* storage unavailable: keep going in memory */ }
}
export function clear(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
