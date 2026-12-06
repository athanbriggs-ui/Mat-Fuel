// Leniency: a few fewer calories on most days pays for one flex day a week with a lot more.
// The week's total stays the same as the plan. Each other day gives up the same amount every week
// (a sixth of the flex share), so "most days" is a steady number; match days keep their full calories,
// so in a match week the flex day is smaller. The 3 days before a weigh-in are never the flex day,
// and no day goes under the calorie floor.
import type { Profile } from '../types';
import type { Targets } from './profile';
import { addDays, isoDate, parseDate } from './profile';
import { dayInfo, type Kind } from './schedule';

export const LENIENCY = [
  { level: 0, label: 'Off: the same calories every day', share: 0 },
  { level: 1, label: 'Some: one flex day about 30% bigger', share: 0.3 },
  { level: 2, label: 'More: one flex day about 50% bigger', share: 0.5 },
] as const;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const FLEXIBLE: Kind[] = ['practice', 'lift', 'break'];   // never a T-day or a match day
const FULL: Kind[] = ['match', 'dual'];                    // match days keep every calorie

export type Role = 'flex' | 'cut' | 'none';
export interface Week {
  start: string;          // Sunday
  flex: string | null;
  bonus: number;          // extra calories on the flex day
  cut: number;            // fewer calories on each other day
  cutDays: string[];
  limited: boolean;       // the calorie floor kept the cut smaller than asked
  flexible: string[];     // days that could be the flex day this week
}

/** How many calories each cut day gives up: the share asked for, spread over the cut days, never under the floor. */
function cutFor(t: Pick<Targets, 'kcal' | 'floor'>, share: number, days: number) {
  const asked = (t.kcal * share) / days;
  const cut = Math.floor(Math.min(asked, Math.max(0, t.kcal - t.floor)) / 5) * 5;
  return { cut: Math.max(0, cut), limited: cut < asked - 5 };
}

/** A week with no matches (6 cut days and the flex day), for explaining the setting. */
export function typicalWeek(t: Pick<Targets, 'kcal' | 'floor'>, level: number) {
  const share = LENIENCY.find(l => l.level === level)?.share ?? 0;
  const { cut, limited } = share ? cutFor(t, share, 6) : { cut: 0, limited: false };
  return { most: t.kcal - cut, flex: t.kcal + cut * 6, cut, bonus: cut * 6, limited };
}

export const weekStart = (iso: string) => { const d = parseDate(iso)!; return isoDate(addDays(d, -d.getDay())); };

export function week(date: string, t: Pick<Targets, 'kcal' | 'floor'>, len: Profile['leniency'], moved?: string): Week {
  const start = weekStart(date);
  const days = Array.from({ length: 7 }, (_, i) => isoDate(addDays(parseDate(start)!, i)));
  const kinds = days.map(d => dayInfo(d).kind);
  // only days from when leniency was turned on: earlier days weren't cut, so they can't pay for a flex day
  const since = len?.since ?? '';
  const flexible = days.filter((d, i) => FLEXIBLE.includes(kinds[i]) && d >= since);
  const none: Week = { start, flex: null, bonus: 0, cut: 0, cutDays: [], limited: false, flexible };
  const share = LENIENCY.find(l => l.level === len?.level)?.share ?? 0;
  if (!share || !flexible.length) return none;

  // the flex day: the one they moved it to, else their usual day, else the next allowed day after it, else the one before
  const want = days[len.day] ?? days[0];
  const flex = moved && flexible.includes(moved) ? moved
    : flexible.includes(want) ? want
    : flexible.find(d => d > want) ?? [...flexible].reverse().find(d => d < want)!;
  const cutDays = days.filter((d, i) => d !== flex && !FULL.includes(kinds[i]) && d >= since);
  if (!cutDays.length) return none;
  const { cut, limited } = cutFor(t, share, 6);
  if (cut <= 0) return { ...none, limited: true };
  return { start, flex, bonus: cut * cutDays.length, cut, cutDays, limited, flexible };
}

export function roleOf(date: string, w: Week): { role: Role; delta: number } {
  if (w.flex === date) return { role: 'flex', delta: w.bonus };
  if (w.cutDays.includes(date)) return { role: 'cut', delta: -w.cut };
  return { role: 'none', delta: 0 };
}

/** Moves calories in or out of a day: protein stays, fat keeps its share, carbs take the rest. Never under the floor. */
export function adjustTargets<T extends Pick<Targets, 'kcal' | 'P' | 'C' | 'F' | 'floor'>>(t: T, delta: number): T {
  if (!delta) return t;
  const goal = Math.max(t.floor, t.kcal + delta);
  const F = Math.round((t.F * goal) / t.kcal);
  let C = Math.max(0, Math.round((goal - 4 * t.P - 9 * F) / 4));
  if (4 * t.P + 4 * C + 9 * F < t.floor) C += Math.ceil((t.floor - (4 * t.P + 4 * C + 9 * F)) / 4);
  return { ...t, F, C, kcal: 4 * t.P + 4 * C + 9 * F };
}
