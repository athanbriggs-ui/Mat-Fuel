// The app's own check on Gemini's meal ideas, the same rules the team server applies (worker/meal-ai.js cleanAnswer),
// so an idea that breaks the plan never shows even if the server is an older version: calories near the meal's target,
// no protein between matches, light on the scale before weigh-in, low fiber on the days before weigh-in, and nothing
// that SPEC.md's safety rules forbid.
import { LEAD_UP_DAYS, LEAD_UP_FIBER } from '../config';
import type { AiOption, Macros3 } from '../types';
import { kcalOf } from './calc';

// the server's two lists, exactly: in the foods, and in the reason given (where "don't skip meals" is fine)
export const BANNED = /laxative|diuretic|water pill|diet pill|sauna|sweat ?suit|rubber suit|plastic suit|fat burner|\bspit/i;
const BANNED_WHY = /laxative|diuretic|sauna|sweat ?suit|diet pill|water pill/i;
export const AI_KCAL = [0.7, 1.35] as const;   // the band the server accepts too
export const MAX_LIGHT = 75;                    // grams of food per 100 calories, at most, before weigh-in

interface SlotLike { id: string; target: Macros3; mult: number; light?: boolean }

/** Before weigh-in, this meal's share of a day under LEAD_UP_FIBER g (by its calories); null on other days. */
export function fiberBudget(dayId: string, slot: SlotLike, slots: SlotLike[]): number | null {
  if (!LEAD_UP_DAYS.includes(dayId) || (dayId === 'dual' && !slot.light)) return null;
  const day = slots.filter(s => dayId !== 'dual' || s.light).reduce((a, s) => a + kcalOf(s.target) * s.mult, 0);
  return day > 0 ? Math.round((LEAD_UP_FIBER * kcalOf(slot.target) / day) * 10) / 10 : null;
}

/** Why a Gemini idea doesn't fit this meal, or '' when it does. */
export function aiMisfit(o: Pick<AiOption, 'name' | 'lines' | 'why' | 'P' | 'C' | 'F' | 'grams' | 'fiber'>, slot: SlotLike, light: boolean, fiberMax: number | null): string {
  if (BANNED.test([o.name, ...o.lines].join(' ')) || BANNED_WHY.test(o.why)) return 'unsafe';
  const k = kcalOf(o), t = kcalOf(slot.target);
  if (t > 0 && (k < t * AI_KCAL[0] || k > t * AI_KCAL[1])) return 'calories';
  if (slot.target.P <= 3 && o.P > 6) return 'protein';
  if (light && o.grams && k > 0 && (o.grams / k) * 100 > MAX_LIGHT) return 'heavy';
  if (fiberMax != null && o.fiber != null && o.fiber > fiberMax + 0.05) return 'fiber';
  return '';
}
