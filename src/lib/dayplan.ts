// Everything about one date's plan: the kind of day (from the schedule), its targets (with leniency) and its meals.
import { plan } from '../data/plan';
import type { AiOption, LoggedFood, Macros, Macros3, Plan, Profile } from '../types';
import { dayTarget, dayTotals } from './calc';
import { adjustTargets, roleOf, week, weekStart } from './leniency';
import { resolve } from './options';
import { estimateExtras } from './parse';
import { computeTargets, type Targets } from './profile';
import { BASE } from '../config';
import { reference, scaleDay } from './scale';
import { dayInfo, dayType } from './schedule';
import { activeSched, clock, clockRange, extraKcal, extrasOn, extraWater, fromMinutes, minutes, practiceOn, type Extra, type UserSched } from './mysched';

const REF = reference(plan);

export interface ExtraToday extends Extra { kcal: number; water: number }

export function planDay(date: string, profile: Profile, moved: Record<string, string> = {}, base: Targets = computeTargets(profile), sched: UserSched = activeSched()) {
  const info = dayInfo(date);
  const day = dayType(info.kind, plan);
  const wk = week(date, base, profile.leniency, moved[weekStart(date)]);
  const lean = { ...roleOf(date, wk), week: wk };
  // extra training (a run, club practice) adds the food it burns; never on a match day
  const extras: ExtraToday[] = info.event ? [] : extrasOn(date, sched).map(x => ({ ...x, kcal: extraKcal(x, profile.weight), water: extraWater(x) }));
  const extraK = extras.reduce((a, x) => a + x.kcal, 0);
  const targets = adjustTargets(base, lean.delta + extraK);
  const practice = info.event ? null : practiceOn(date, sched);
  const slots = scaleDay(day, targets, REF).map(s => ({ ...s, ...clockFor(s.id, s.phase, practice) }));
  // the day's water: baseline plus what practice, matches and extras add
  const waterTarget = base.waterOz + (day.water.targetOz - BASE.waterOz) + extras.reduce((a, x) => a + x.water, 0);
  return { date, info, day, base, targets, lean, slots, waterTarget, extras, extraKcal: extraK, practice };
}

/** Clock times for the snack before practice (2–3 hours before) and the one after (within 45 minutes), when practice times are set. */
function clockFor(id: string, phase: string | null, pr: ReturnType<typeof practiceOn> | null): { at?: string } {
  if (!pr || pr.kind === 'break' || !phase) return {};
  if (id === 'pre' && pr.start) return { at: clockRange(fromMinutes(minutes(pr.start) - 180), fromMinutes(minutes(pr.start) - 120)) };
  if (id === 'post' && pr.end) return { at: `by ${clock(fromMinutes(minutes(pr.end) + 45))}` };
  return {};
}
export type DayPlan = ReturnType<typeof planDay>;

export interface DayLog { sel: Record<string, string>; ate?: Record<string, boolean>; foods?: Record<string, LoggedFood[]> }

/** What was eaten that day: each meal's option the wrestler marked "Ate this", plus the foods they logged. Planned meals don't count.
 *  `bySlot` holds each meal's eaten numbers per serving of the meal (logged foods divided by how many times the meal counts), for carb timing. */
export function eaten(p: DayPlan, d: DayLog, pool: Record<string, AiOption>, mealPlan: Plan = plan) {
  const picked: Record<string, Macros3 | undefined> = {};
  const bySlot: Record<string, Macros3 | undefined> = {};
  const meals: string[] = [];
  const extra = { P: 0, C: 0, F: 0, kcal: 0 };
  let count = 0, fiber = 0, Na = 0, missing = 0, any = false;
  for (const slot of p.slots) {
    const k = d.ate?.[slot.id] ? d.sel[slot.id] : undefined;
    const o = k ? resolve(k, slot, mealPlan, pool) : null;
    const foods = d.foods?.[slot.id] ?? [];
    const names: string[] = [];
    const m = { P: 0, C: 0, F: 0 };
    if (o) {
      picked[slot.id] = o.macros; names.push(o.name);
      m.P += o.macros.P; m.C += o.macros.C; m.F += o.macros.F;
      if (o.fiber == null && o.Na == null) missing++;
      else { any = true; fiber += (o.fiber ?? 0) * slot.mult; Na += (o.Na ?? 0) * slot.mult; }
    }
    for (const f of foods) {
      extra.P += f.P; extra.C += f.C; extra.F += f.F; extra.kcal += f.kcal; names.push(f.name);
      m.P += f.P / slot.mult; m.C += f.C / slot.mult; m.F += f.F / slot.mult;
      if (f.fiber != null || f.Na != null) { any = true; fiber += f.fiber ?? 0; Na += f.Na ?? 0; }
      else {
        // logged without them (quick add, an older log): count them from the food list when the food is on it
        const e = estimateExtras([[f.amount, f.name].filter(Boolean).join(' ')], mealPlan.foods);
        if (e.skipped) missing++; else { any = true; fiber += e.fiber; Na += e.Na; }
      }
    }
    if (names.length) { meals.push(`${slot.label}: ${names.join(', ')}`); count++; bySlot[slot.id] = m; }
  }
  const t = dayTotals(p.slots, picked);
  const totals: Macros = { P: t.P + extra.P, C: t.C + extra.C, F: t.F + extra.F, kcal: t.kcal + extra.kcal };
  return { picked, bySlot, meals, totals, target: dayTarget(p.slots), count, slots: p.slots.length, extras: { fiber, Na, missing, any } };
}

/** A day counts toward the streak once at least half its meals are eaten or have food logged. */
export const onTrack = (e: { count: number; slots: number }) => e.slots > 0 && e.count * 2 >= e.slots;

/** Days in a row on track, ending today (or yesterday, while today is still going). */
export function streakOf(done: string[], today: string): number {
  const set = new Set(done);
  const back = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d - 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  let d = set.has(today) ? today : back(today), n = 0;
  while (set.has(d) && n < 999) { n++; d = back(d); }
  return n;
}
