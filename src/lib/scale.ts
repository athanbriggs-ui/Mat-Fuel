// Fits the Appendix A plan (built for 1,700 kcal) to each teammate's targets.
import type { DayType, Food, FoodId, Option, Plan, Slot } from '../types';
import { dayTarget, kcalOf, phaseTargets } from './calc';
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
  return day.slots.map(s => {
    const cf = !phased || !s.phase ? rC : s.phase === 'before' ? before / ph.before : after / ph.after;
    const k = s.k ?? 1;
    const target = { P: s.target.P * rP * k, C: s.target.C * cf * k, F: s.target.F * rF * k };
    let portion = kcalOf(target) / kcalOf(s.target);
    if (Math.abs(portion - 1) < 0.03) portion = 1;
    return { ...s, target, base: s.target, portion };
  });
}

/** Foods you only count whole (no half eggs or half tuna pouches). */
const WHOLE = new Set(['egg', 'ricecake', 'applesauce', 'tuna']);
const STEP: Record<Food['unit'], number> = { '': 0.5, cup: 0.25, oz: 0.5, tbsp: 0.25, tsp: 0.5 };
const THIRDS = [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1];

/** Rounds an amount to something you can measure: whole eggs, ½ banana, ⅓ cup, ½ oz… */
export function measurable(id: FoodId, f: Food, amount: number): number {
  if (WHOLE.has(id)) return Math.max(1, Math.round(amount));
  if (f.unit === 'cup' || f.unit === 'tbsp') {
    const whole = Math.floor(amount);
    const frac = THIRDS.reduce((b, x) => (Math.abs(amount - whole - x) < Math.abs(amount - whole - b) ? x : b), 0);
    return Math.max(0.25, whole + frac);
  }
  const step = STEP[f.unit] ?? 0.25;
  return Math.max(step, Math.round(amount / step) * step);
}

/** Scales an option's portions to this teammate, each rounded to an amount you can measure. */
export function scaleItems(option: Pick<Option, 'items'>, foods: Plan['foods'], factor: number): [FoodId, number][] {
  if (factor === 1) return option.items;
  return option.items.map(([id, q]) => {
    const f = foods[id];
    return [id, +(measurable(id, f, f.per * q * factor) / f.per).toFixed(4)];
  });
}
