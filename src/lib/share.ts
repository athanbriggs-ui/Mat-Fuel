// "Share with my coach": what a wrestler's phone sends to the team server, and the calls that send or delete it.
// Only when the wrestler turns it on. Teammates never see it; the coach reads it with a separate coach code.
import { AI_PROXY } from '../config';
import type { AppState } from '../state';
import type { Profile } from '../types';
import { eaten, planDay } from './dayplan';
import { brandFoods } from './pantry';
import { plan } from '../data/plan';
import { addDays, computeTargets, GOALS, isoDate, parseDate } from './profile';
import { dayInfo, eventTitle, type Kind } from './schedule';

export const shareAvailable = () => !!AI_PROXY;
export const shareReady = (p: Profile | null) => !!(p && p.share.on && p.share.name.trim() && AI_PROXY);

const r1 = (n: number) => Math.round(n * 10) / 10;
const DAYS_SENT = 14;      // days of meals and water
const WEIGHTS_SENT = 60;   // days of weigh-ins

export interface SharedDay {
  date: string;
  kind: Kind;
  event?: string;
  flex?: 'flex' | 'cut';
  plan: { kcal: number; P: number; C: number; F: number };
  ate: { kcal: number; P: number; C: number; F: number };   // what they marked as their meals
  meals: string[];                                          // "Breakfast: Egg and bagel"
  of: number;                                               // meals in the plan that day
  water: number;
  waterTarget: number;
}
export interface Shared {
  v: 1;
  weight: number;
  goalWeight: number;
  goalDate: string;
  goalEvent?: string;
  goals: string[];
  leniency: number;
  targets: { kcal: number; P: number; C: number; F: number; waterOz: number; floor: number; bigCut: boolean;
    pace: { direction: string; level: string; lbPerWeek: number; pctPerWeek: number; diff: number } };
  weights: Record<string, number>;
  days: SharedDay[];
}

const round = (m: { kcal: number; P: number; C: number; F: number }) => ({ kcal: Math.round(m.kcal), P: Math.round(m.P), C: Math.round(m.C), F: Math.round(m.F) });

/** The wrestler's log as the coach sees it: no favorites, foods to avoid or reminders, only the numbers and meal names. */
export function buildShared(s: AppState, today: string): Shared | null {
  const p = s.profile;
  if (!p) return null;
  const t = computeTargets(p);
  const pool = { ...s.ai, ...s.mine };
  const meals = brandFoods(plan, s.pantry).plan;   // only the numbers of what was eaten go to the coach, never the pantry
  const from = (n: number) => isoDate(addDays(parseDate(today)!, -n));
  const days: SharedDay[] = [];
  for (let i = DAYS_SENT - 1; i >= 0; i--) {
    const date = from(i);
    const ds = s.days[date];
    // only what was eaten counts: a planned meal the wrestler hasn't marked "Ate this" isn't sent
    if (!ds || (!Object.values(ds.ate ?? {}).some(Boolean) && !Object.values(ds.foods ?? {}).some(f => f.length) && !ds.water)) continue;
    const dp = planDay(date, p, s.flex, t);
    const e = eaten(dp, ds, pool, meals);
    days.push({
      date, kind: dp.info.kind,
      ...(dp.info.event ? { event: eventTitle(dp.info.event) } : {}),
      ...(dp.lean.role !== 'none' ? { flex: dp.lean.role } : {}),
      plan: round(e.target), ate: round(e.totals), meals: e.meals.slice(0, 8).map(m => m.slice(0, 90)), of: dp.slots.length,
      water: ds.water, waterTarget: dp.waterTarget,
    });
  }
  const since = from(WEIGHTS_SENT);
  const goalInfo = p.goalDate ? dayInfo(p.goalDate) : null;
  return {
    v: 1,
    weight: p.weight, goalWeight: p.goalWeight, goalDate: p.goalDate,
    ...(goalInfo?.event ? { goalEvent: eventTitle(goalInfo.event) } : {}),
    goals: p.goals.map(id => GOALS.find(g => g.id === id)?.label || id).slice(0, 8),
    leniency: p.leniency.level,
    targets: {
      kcal: t.kcal, P: t.P, C: t.C, F: t.F, waterOz: t.waterOz, floor: t.floor, bigCut: t.bigCut,
      pace: { direction: t.pace.direction, level: t.pace.level, lbPerWeek: r1(t.pace.lbPerWeek), pctPerWeek: r1(t.pace.pctPerWeek), diff: r1(t.pace.diff) },
    },
    weights: Object.fromEntries(Object.entries(s.weights).filter(([d]) => d >= since && d <= today).sort(([a], [b]) => a.localeCompare(b))),
    days,
  };
}

async function post(path: string, body: unknown, keepalive = false) {
  let r: Response;
  try {
    r = await fetch(`${AI_PROXY}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive });
  } catch {
    throw new Error(navigator.onLine === false ? 'You’re offline. It’ll send when you’re back online.' : 'Couldn’t reach the team server.');
  }
  let j: any = null;
  try { j = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw new Error((j && j.error) || 'The team server had a problem.');
  return j;
}

export const syncLog = (p: Profile, device: string, data: Shared, keepalive = false) =>
  post('/sync', { code: p.share.code.trim(), id: device, name: p.share.name.trim().slice(0, 40), data }, keepalive);

const FORGET = 'matfuel.forget';
/** Deletes the log from the team server; if that fails (offline), tries again the next time the app opens. */
export async function forgetLog(code: string, device: string) {
  try {
    await post('/forget', { code: code.trim(), id: device });
    try { localStorage.removeItem(FORGET); } catch { /* */ }
  } catch (e) {
    try { localStorage.setItem(FORGET, JSON.stringify({ code, device })); } catch { /* */ }
    throw e;
  }
}
export function retryForget() {
  let j: { code?: string; device?: string } | null = null;
  try { j = JSON.parse(localStorage.getItem(FORGET) || 'null'); } catch { /* */ }
  if (j && typeof j.code === 'string' && typeof j.device === 'string') void forgetLog(j.code, j.device).catch(() => {});
}
export const dropForget = () => { try { localStorage.removeItem(FORGET); } catch { /* */ } };

/** Checks the team code and that the server keeps logs, before sharing turns on. */
export async function checkShare(code: string) {
  const j = await post('/check', { code: code.trim() });
  if (!j?.sharing) throw new Error('Sharing with your coach isn’t set up on the team server yet. Ask your coach.');
}

// what was last sent, so an unchanged log isn't sent again
const SENT = 'matfuel.sent';
export const hash = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
export function lastSent(): { hash: string; at: string } | null {
  try { const j = JSON.parse(localStorage.getItem(SENT) || 'null'); return j && typeof j.at === 'string' ? j : null; } catch { return null; }
}
export const markSent = (h: string | null) => {
  try { if (h) localStorage.setItem(SENT, JSON.stringify({ hash: h, at: new Date().toISOString() })); else localStorage.removeItem(SENT); } catch { /* storage full or off */ }
};

// ---------- coach ----------

export interface CoachRow { id: string; name: string; updated: string; data: Shared | null }
export const fetchTeam = async (coach: string): Promise<{ rows: CoachRow[]; now: string }> => {
  const j = await post('/coach', { coach: coach.trim() });
  return { rows: Array.isArray(j?.rows) ? j.rows : [], now: String(j?.now || new Date().toISOString()) };
};
export const removeWrestler = (coach: string, id: string) => post('/coach/remove', { coach: coach.trim(), id });
