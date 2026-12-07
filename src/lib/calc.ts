// Calculation rules from SPEC.md section 5, with the team's on-target ranges (config RANGES).
import { RANGES } from '../config';
import type { DayType, Detail, Food, Macros, Macros3, Option, Plan, Slot } from '../types';

export const kcalOf = (m: Macros3): number => 4 * m.P + 4 * m.C + 9 * m.F;
const withKcal = (m: Macros3): Macros => ({ P: m.P, C: m.C, F: m.F, kcal: kcalOf(m) });
const zero = (): Macros3 => ({ P: 0, C: 0, F: 0 });

/** Option macros: for each [foodId, q], add food × q. Calories = 4P + 4C + 9F. */
export function optionMacros(option: Pick<Option, 'items'>, foods: Plan['foods']): Macros {
  const m = zero();
  for (const [id, q] of option.items) {
    const f = foods[id];
    if (!f) throw new Error(`Unknown food "${id}"`);
    m.P += f.P * q; m.C += f.C * q; m.F += f.F * q;
  }
  return withKcal(m);
}

/** Day target: sum over slots of slot.target × slot.mult. */
export function dayTarget(slots: Pick<Slot, 'target' | 'mult'>[]): Macros {
  const m = zero();
  for (const s of slots) { m.P += s.target.P * s.mult; m.C += s.target.C * s.mult; m.F += s.target.F * s.mult; }
  return withKcal(m);
}

/** Day totals: the selected option's macros × slot.mult; unselected slots count as zero. */
export function dayTotals(slots: Pick<Slot, 'id' | 'mult'>[], picked: Record<string, Macros3 | undefined>): Macros {
  const m = zero();
  for (const s of slots) {
    const p = picked[s.id];
    if (!p) continue;
    m.P += p.P * s.mult; m.C += p.C * s.mult; m.F += p.F * s.mult;
  }
  return withKcal(m);
}

export const hasPhases = (day: Pick<DayType, 'slots'>) => day.slots.some(s => s.phase !== null);

export interface CarbTiming { before: number; after: number; beforePct: number; afterPct: number; ok: boolean; any: boolean }

/** Carbs from 'before' vs 'after' slots, as shares of the picked carbs. ok = anywhere from 60:40 to 70:30. */
export function carbTiming(slots: Pick<Slot, 'id' | 'mult' | 'phase'>[], picked: Record<string, Macros3 | undefined>, range: Band = RANGES.carbsBefore): CarbTiming {
  let before = 0, after = 0;
  for (const s of slots) {
    const p = picked[s.id];
    if (!p || !s.phase) continue;
    if (s.phase === 'before') before += p.C * s.mult; else after += p.C * s.mult;
  }
  const total = before + after;
  const beforePct = total > 0 ? (before / total) * 100 : 0;
  const r = Math.round(beforePct);
  return { before, after, beforePct, afterPct: total > 0 ? 100 - beforePct : 0, ok: total > 0 && r >= range.low && r <= range.high, any: total > 0 };
}

/** Planned 'before' / 'after' carbs for a day's slot targets. */
export function phaseTargets(slots: Pick<Slot, 'target' | 'mult' | 'phase'>[]) {
  let before = 0, after = 0;
  for (const s of slots) {
    if (s.phase === 'before') before += s.target.C * s.mult;
    else if (s.phase === 'after') after += s.target.C * s.mult;
  }
  return { before, after };
}

export type Status = 'ok' | 'under' | 'over' | 'neutral';
export interface Band { low: number; high: number }

/** The on-target band around a target: ±10%. */
export const band = (target: number, tol: number = RANGES.other): Band => ({ low: target * (1 - tol), high: target * (1 + tol) });
/** Protein: ±10%, or only about 4 g under the goal (and still 10% over) when coming down big. */
export const proteinBand = (target: number, bigCut: boolean): Band => ({
  low: bigCut ? target - RANGES.proteinBigCutUnder : target * (1 - RANGES.protein),
  high: target * (1 + RANGES.protein),
});

/** ok inside the band (±10% by default); over above; under below; neutral when nothing is picked. */
export function status(actual: number, target: number, b: Band = band(target)): Status {
  if (!actual) return 'neutral';
  const a = Math.round(actual), e = 1e-6;
  if (a >= b.low - e && a <= b.high + e) return 'ok';
  return a > b.high ? 'over' : 'under';
}
/** The band as whole numbers, the way the tracker shows it. */
export const bandText = (b: Band) => `${Math.ceil(b.low - 1e-6)}–${Math.floor(b.high + 1e-6)}`;

const FRACTIONS: [number, string][] = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
/** 0.25 → "¼", 1.25 → "1¼", 2 → "2", 0.33 → "⅓" (nearest of ¼ ⅓ ½ ⅔ ¾ or a whole number). */
export function formatAmount(x: number): string {
  if (!(x > 0)) return '0';
  let whole = Math.floor(x);
  const frac = x - whole;
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) if (Math.abs(frac - f[0]) < Math.abs(frac - best[0])) best = f;
  if (best[0] === 1) { whole += 1; best = FRACTIONS[0]; }
  if (whole === 0 && !best[1]) return formatAmount(0.25);   // never show "0" for a real amount
  return (whole ? String(whole) : '') + best[1];
}

/** Grams as shown: to the gram under 20 g, else to the nearest 5 g. */
export const roundGrams = (g: number) => (g < 20 ? Math.max(1, Math.round(g)) : Math.round(g / 5) * 5);
/** 28.35 g → "1", 160 g → "5.6" (ounces, one decimal, no trailing .0). */
export const ozText = (g: number) => String(+(g / 28.35).toFixed(g >= 285 ? 0 : 1));
/** 240 ml → "8.1" (US fluid ounces). */
export const flOzText = (ml: number) => String(+(ml / 29.57).toFixed(ml >= 295 ? 0 : 1));
/** The weight of an amount of a food, rounded the way it's shown. */
export const gramsOf = (food: Food, q: number) => roundGrams(food.g * q);
/** "412 g · 14.5 oz" */
export const weightText = (g: number) => `${Math.round(g).toLocaleString('en-US')} g · ${ozText(g)} oz`;

/**
 * Weights, not cups:
 *   weighed foods  "160 g (5.6 oz) cooked white rice"
 *   spoon foods    "30 g (2 tbsp) peanut butter"      (the spoon is how most people measure these)
 *   drinks         "240 ml (8.1 fl oz) skim milk"
 *   counted foods  "2 large eggs (100 g)"
 */
export function ingredientText(food: Food, q: number): string {
  const amount = food.per * q, g = gramsOf(food, q);
  if (!food.unit) return `${formatAmount(amount)} ${amount <= 1 ? food.name : food.plural} (${g} g)`;
  if (food.liquid) return `${g} ml (${flOzText(g)} fl oz) ${food.name}`;
  if (food.unit === 'tbsp' || food.unit === 'tsp') return `${g} g (${formatAmount(amount)} ${food.unit}) ${food.name}`;
  return `${g} g (${ozText(g)} oz) ${food.name}`;
}
/** The meal's total weight, the sum of the weights shown on its lines. */
/** Grams of food per 100 calories: the lower, the less the meal weighs on the scale for the same fuel. */
export const gramsPer100 = (o: { grams?: number; macros: { kcal: number } }) =>
  o.grams && o.macros.kcal > 0 ? (o.grams / o.macros.kcal) * 100 : Infinity;
/** Before weigh-in: meals that weigh the least for their calories first (ones with no weight known go last). */
export const lightestFirst = <T extends { grams?: number; macros: { kcal: number } }>(options: T[]) =>
  options.map((o, i) => [o, i] as const).sort((a, b) => gramsPer100(a[0]) - gramsPer100(b[0]) || a[1] - b[1]).map(([o]) => o);
/** The 72 hours before weigh-in: lowest-fiber meals first (ones with no fiber known go last). */
export const lowestFiberFirst = <T extends { fiber?: number }>(options: T[]) =>
  options.map((o, i) => [o, i] as const).sort((a, b) => (a[0].fiber ?? Infinity) - (b[0].fiber ?? Infinity) || a[1] - b[1]).map(([o]) => o);
export const itemsGrams = (items: [string, number][], foods: Record<string, Food>) =>
  items.reduce((s, [id, q]) => s + (foods[id] ? gramsOf(foods[id], q) : 0), 0);

export const round = (n: number) => Math.round(n);
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** Fiber (g) and sodium (mg) of a built-in meal's items. */
export function itemsExtras(items: [string, number][], foods: Record<string, Food>) {
  let fiber = 0, Na = 0;
  for (const [id, q] of items) { const f = foods[id]; if (f) { fiber += f.fiber * q; Na += f.Na * q; } }
  return { fiber: Math.round(fiber * 10) / 10, Na: Math.round(Na) };
}
/** Each ingredient's numbers, for the details dropdown. */
export const itemsDetail = (items: [string, number][], foods: Record<string, Food>): Detail[] => items.filter(([id]) => foods[id]).map(([id, q]) => {
  const f = foods[id], r = (n: number) => Math.round(n * 10) / 10;
  return { line: ingredientText(f, q), P: r(f.P * q), C: r(f.C * q), F: r(f.F * q), fiber: r(f.fiber * q), Na: Math.round(f.Na * q), ...(f.brand ? { brand: f.brand } : {}) };
});

/** The day's fiber and sodium from the picked meals; `missing` counts picked meals whose numbers aren't known. */
export function dayExtras(slots: Pick<Slot, 'id' | 'mult'>[], picked: Record<string, { fiber?: number; Na?: number } | undefined>) {
  let fiber = 0, Na = 0, missing = 0, any = false;
  for (const s of slots) {
    const p = picked[s.id];
    if (!p) continue;
    any = true;
    if (p.fiber == null && p.Na == null) { missing++; continue; }
    fiber += (p.fiber ?? 0) * s.mult; Na += (p.Na ?? 0) * s.mult;
  }
  return { fiber: Math.round(fiber * 10) / 10, Na: Math.round(Na), missing, any };
}
