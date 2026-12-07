// Everything about one date's plan: the kind of day (from the schedule), its targets (with leniency) and its meals.
import { plan } from '../data/plan';
import type { AiOption, Macros, Macros3, Plan, Profile } from '../types';
import { dayTarget, dayTotals } from './calc';
import { adjustTargets, roleOf, week, weekStart } from './leniency';
import { resolve } from './options';
import { computeTargets, type Targets } from './profile';
import { BASE } from '../config';
import { reference, scaleDay } from './scale';
import { dayInfo, dayType } from './schedule';

const REF = reference(plan);

export function planDay(date: string, profile: Profile, moved: Record<string, string> = {}, base: Targets = computeTargets(profile)) {
  const info = dayInfo(date);
  const day = dayType(info.kind, plan);
  const wk = week(date, base, profile.leniency, moved[weekStart(date)]);
  const lean = { ...roleOf(date, wk), week: wk };
  const targets = adjustTargets(base, lean.delta);
  const slots = scaleDay(day, targets, REF);
  const waterTarget = base.waterOz + (day.water.targetOz - BASE.waterOz);   // the day's water: baseline plus what practice or matches add
  return { date, info, day, base, targets, lean, slots, waterTarget };
}
export type DayPlan = ReturnType<typeof planDay>;

/** What was eaten that day: the picked option in each meal. */
export function eaten(p: DayPlan, sel: Record<string, string>, pool: Record<string, AiOption>, mealPlan: Plan = plan) {
  const picked: Record<string, Macros3 | undefined> = {};
  const meals: string[] = [];
  for (const slot of p.slots) {
    const k = sel[slot.id];
    const o = k ? resolve(k, slot, mealPlan, pool) : null;
    if (o) { picked[slot.id] = o.macros; meals.push(`${slot.label}: ${o.name}`); }
  }
  return { picked, meals, totals: dayTotals(p.slots, picked) as Macros, target: dayTarget(p.slots) };
}
