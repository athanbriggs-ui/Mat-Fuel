// Fits the Appendix A plan (built for 1,700 kcal) to each teammate's targets.
import type { DayType, Food, FoodId, Option, Plan, Slot } from '../types';
import { dayTarget, kcalOf, phaseTargets, roundGrams } from './calc';
import type { Targets } from './profile';

export interface ScaledSlot extends Slot {
  base: Slot['target'];    // the slot's target in Appendix A
  portion: number;         // how much bigger/smaller this teammate's portions are than Appendix A's
}

/** The reference day the plan's numbers come from (128 P / 207 C / 40 F). */
export function reference(plan: Plan) {
  return dayTarget(plan.days[0].slots);
}

export function scaleDay(day: DayType, t: Pick<Targets, 'P' | 'C' | 'F' | 'split'>, ref: { P: number; C: number; F: number }): ScaledSlot[] {
  const rP = t.P / ref.P, rF = t.F / ref.F, rC = t.C / ref.C;
  const ph = phaseTargets(day.slots);
  const phased = ph.before > 0 && ph.after > 0;
  const before = Math.round((t.C * t.split) / 100), after = t.C - before;
  const targets = day.slots.map(s => {
    const cf = !phased || !s.phase ? rC : s.phase === 'before' ? before / ph.before : after / ph.after;
    const k = s.k ?? 1;
    return { P: s.target.P * rP * k, C: s.target.C * cf * k, F: s.target.F * rF * k };
  });
  // A day whose meals lean on protein or fat more than the reference can land a few calories under the day's total when
  // scaled; carbs (every slot alike, so 70:30 holds) make up the gap. Never under the plan's calories.
  const short = kcalOf(t) - day.slots.reduce((a, s, i) => a + kcalOf(targets[i]) * s.mult, 0);
  const carbs = day.slots.reduce((a, s, i) => a + targets[i].C * s.mult, 0);
  if (short > 0.5 && carbs > 0) for (const x of targets) x.C *= 1 + short / 4 / carbs;
  return day.slots.map((s, i) => {
    const target = targets[i];
    let portion = kcalOf(target) / kcalOf(s.target);
    if (Math.abs(portion - 1) < 0.03) portion = 1;
    return { ...s, target, base: s.target, portion };
  });
}

/** Foods you only count whole (no half eggs or half tuna pouches). */
const WHOLE = new Set(['egg', 'ricecake', 'applesauce', 'tuna']);
/** Rounds an amount to something you can measure: whole eggs, ½ banana; weighed foods to the gram (under 20 g) or 5 g. */
export function measurable(id: FoodId, f: Food, amount: number): number {
  if (WHOLE.has(id)) return Math.max(1, Math.round(amount));
  if (!f.unit) return Math.max(0.5, Math.round(amount / 0.5) * 0.5);
  return (roundGrams((amount / f.per) * f.g) / f.g) * f.per;
}

const kcalItems = (items: [FoodId, number][], foods: Plan['foods']) => items.reduce((a, [id, q]) => a + (foods[id] ? kcalOf(foods[id]) * q : 0), 0);
/** How far a scaled meal may land from its scaled calories after rounding, before a weighed food is nudged back. */
const DRIFT = 0.03;

/**
 * Scales an option's portions to this teammate, each rounded to an amount you can measure. Rounding whole eggs, pouches
 * or half bananas can move a meal well off its calories, so the weighed foods (largest first) then absorb the difference,
 * within half to double their own amount. At factor 1 (SPEC.md's numbers) nothing changes.
 */
export function scaleItems(option: Pick<Option, 'items'>, foods: Plan['foods'], factor: number): [FoodId, number][] {
  if (factor === 1) return option.items;
  const out: [FoodId, number][] = option.items.map(([id, q]) => {
    const f = foods[id];
    return [id, +(measurable(id, f, f.per * q * factor) / f.per).toFixed(4)];
  });
  const want = kcalItems(option.items, foods) * factor;
  let got = kcalItems(out, foods);
  const flex = out.map((_, i) => i)
    .filter(i => { const [id] = out[i]; return !WHOLE.has(id) && !!foods[id]?.unit && kcalOf(foods[id]) > 0; })
    .sort((a, b) => kcalOf(foods[out[b][0]]) * out[b][1] - kcalOf(foods[out[a][0]]) * out[a][1]);
  for (const i of flex) {
    if (Math.abs(got - want) <= DRIFT * want) break;
    const [id, q] = out[i], f = foods[id], per = kcalOf(f);
    const aim = Math.min(2 * q, Math.max(0.5 * q, q + (want - got) / per));
    const nq = +(measurable(id, f, f.per * aim) / f.per).toFixed(4);
    if (nq <= 0) continue;
    got += (nq - q) * per;
    out[i] = [id, nq];
  }
  // Still off (a meal mostly of bagels or bananas): try the count foods too, in halves, only where that brings it closer.
  const counts = out.map((_, i) => i)
    .filter(i => { const [id] = out[i]; return !WHOLE.has(id) && !foods[id]?.unit && kcalOf(foods[id]) > 0; })
    .sort((a, b) => kcalOf(foods[out[b][0]]) * out[b][1] - kcalOf(foods[out[a][0]]) * out[a][1]);
  for (const i of counts) {
    if (Math.abs(got - want) <= DRIFT * want) break;
    const [id, q] = out[i], f = foods[id], per = kcalOf(f);
    const aim = Math.min(2 * q, Math.max(0.5 * q, q + (want - got) / per));
    const nq = +(measurable(id, f, f.per * aim) / f.per).toFixed(4);
    const next = got + (nq - q) * per;
    if (nq <= 0 || Math.abs(next - want) >= Math.abs(got - want)) continue;
    got = next;
    out[i] = [id, nq];
  }
  return out;
}
