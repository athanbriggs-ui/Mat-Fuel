// Calculation rules from SPEC.md section 5, with the team's on-target ranges (config RANGES).
import { RANGES } from '../config';
import type { DayType, Food, Macros, Macros3, Option, Plan, Slot } from '../types';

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

/** "{amount} {unit} {name}" with a unit, else "{amount} {name|plural}" (singular when amount ≤ 1). */
export function ingredientText(food: Food, q: number): string {
  const amount = food.per * q;
  const a = formatAmount(amount);
  if (food.unit) return `${a} ${food.unit} ${food.name}`;
  return `${a} ${amount <= 1 ? food.name : food.plural}`;
}

export const round = (n: number) => Math.round(n);
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
