// The Munchmark link: what the wrestler logs in Munchmark (the calorie tracker) shows up here too, so nothing is
// logged twice. MatFuel makes a random link code; Munchmark sends each day's foods, water and morning weigh-in to
// a mailbox on the team server under that code, and MatFuel picks them up when it opens (and every few minutes).
// Foods from Munchmark go to the meal of the day they fit (breakfast, lunch, dinner, or a snack by the time it was eaten).
import { AI_PROXY } from '../config';
import type { LoggedFood } from '../types';

export const MUNCHMARK_URL = 'https://munchmarkai.app/';
export const linkAvailable = () => !!AI_PROXY;

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no I, L, O, 0 or 1, so it can be typed by hand
export function newLinkCode(): string {
  const out: string[] = [];
  const buf = new Uint8Array(40);
  while (out.length < 20) {
    crypto.getRandomValues(buf);
    for (const b of buf) if (b < 248 && out.length < 20) out.push(ABC[b % 31]);   // 248 = 8 × 31: no bias
  }
  return out.join('');
}
export const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const validCode = (v: string) => /^[A-HJKMNP-Z2-9]{20}$/.test(cleanCode(v));
/** ABCDE-FGHJK-MNPQR-STUVW */
export const prettyCode = (v: string) => cleanCode(v).replace(/(.{5})(?=.)/g, '$1-');
/** Opens Munchmark with the code, so it connects in one tap (it asks first). */
export const connectUrl = (code: string) => `${MUNCHMARK_URL}#matfuel=${prettyCode(code)}`;

export type MunchMeal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export interface MunchFood {
  id: string; name: string; meal: MunchMeal;
  min?: number;          // minutes after midnight it was logged
  kcal: number; P: number; C: number; F: number; fiber?: number; Na?: number;
  amount?: string;
}
export interface MunchDay { foods: MunchFood[]; water?: number; weight?: number }
export interface MunchBox { at: string | null; days: Record<string, MunchDay> }

async function post(path: string, body: unknown) {
  let r: Response;
  try {
    r = await fetch(`${AI_PROXY}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error(navigator.onLine === false ? 'You’re offline.' : 'Couldn’t reach the team server.');
  }
  let j: any = null;
  try { j = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw new Error((j && j.error) || 'The team server had a problem.');
  return j;
}
export async function fetchBox(code: string): Promise<MunchBox> {
  const j = await post('/link/get', { link: cleanCode(code) });
  return { at: typeof j?.at === 'string' ? j.at : null, days: j?.days && typeof j.days === 'object' ? j.days : {} };
}
export const forgetBox = (code: string) => post('/link/forget', { link: cleanCode(code) });

/** Which of the day's meals a Munchmark food goes to. */
export function slotFor(f: Pick<MunchFood, 'meal' | 'min'>, slots: { id: string; label: string }[]): string {
  const ids = slots.map(s => s.id);
  const pick = (...want: (string | undefined)[]) => want.find(id => id && ids.includes(id)) ?? ids[0];
  const lunch = slots.find(s => s.label === 'Lunch')?.id;
  if (f.meal === 'breakfast') return pick('brk', 'mw');
  if (f.meal === 'lunch') return pick(lunch, 'lun', 'mx', 'mb');
  if (f.meal === 'dinner') return pick('din', 'mz', 'mev', ids[ids.length - 1]);
  // a snack: by the time it was logged
  const m = f.min ?? 15 * 60;
  if (ids.includes('mw')) return m < 11 * 60 ? pick('mw') : m >= 20 * 60 ? pick('mev', 'mz') : pick('mb', 'mx', 'mz');
  if (m < 10 * 60 + 30) return pick('brk');
  if (m < 14 * 60) return pick(lunch, 'lun', 'brk');
  if (m < 17 * 60 + 30) return pick('pre', 'post', lunch);
  if (m < 20 * 60) return pick(lunch === 'post' ? 'pre' : 'post', 'pre', 'din');
  return pick('eve', 'din');
}

/** Munchmark's foods for one day, sorted into its meals, as logged foods. */
export function foodsFor(day: MunchDay, slots: { id: string; label: string }[], skip: string[] = []): Record<string, LoggedFood[]> {
  const out: Record<string, LoggedFood[]> = {};
  for (const f of day.foods ?? []) {
    const id = `mm:${f.id}`;
    if (skip.includes(id)) continue;
    const food: LoggedFood = {
      id, name: String(f.name).slice(0, 60), amount: f.amount ? String(f.amount).slice(0, 40) : '', src: 'munchmark',
      P: f.P, C: f.C, F: f.F, kcal: f.kcal,
      ...(f.fiber != null ? { fiber: f.fiber } : {}), ...(f.Na != null ? { Na: f.Na } : {}),
    };
    (out[slotFor(f, slots)] ||= []).push(food);
  }
  return out;
}
