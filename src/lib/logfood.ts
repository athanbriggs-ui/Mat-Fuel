// Logging what was eaten: find a food (the built-in list, the pantry's labels, the wrestler's own meals, foods logged
// lately, or USDA and Open Food Facts through the team server), pick how much, and turn it into a LoggedFood.
import type { AiOption, Food, Label, LoggedFood, PantryItem } from '../types';
import { formatAmount, kcalOf } from './calc';
import { norm } from './pantry';

export interface Per { P: number; C: number; F: number; kcal: number; fiber?: number; Na?: number }
/** A food that can be logged: its numbers for one serving, and what a serving is. */
export interface Candidate {
  key: string;
  name: string;
  brand?: string;
  src: LoggedFood['src'];
  serving: string;          // "1 cup", "1 bar (40 g)", "100 g", "1 meal"
  per: Per;                 // for one serving
  grams?: number;           // one serving's weight, when known (lets the amount be typed in grams or ounces)
  measures?: { text: string; grams: number }[];   // other common amounts ("1 medium", "1 cup, sliced")
  note?: string;            // where it's from, shown under the name
}

let seq = 0;
export const foodId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const servingOf = (f: Food) => (f.unit ? `${formatAmount(f.per)} ${f.unit}` : `${formatAmount(f.per)} ${f.per === 1 ? f.name : f.plural}`);
export const fromBuiltIn = (id: string, f: Food): Candidate => ({
  key: `food:${id}`, name: f.name.replace(/^(medium|large|scoop) /, s => (s === 'scoop ' ? '' : s)), src: 'food', serving: servingOf(f),
  per: { P: f.P, C: f.C, F: f.F, kcal: Math.round(kcalOf(f)), fiber: f.fiber, Na: f.Na }, grams: f.g, note: 'Built-in food list',
});
export const fromPantry = (it: PantryItem & { label: Label }): Candidate => ({
  key: `pantry:${it.id}`, name: it.name, ...(it.brand ? { brand: it.brand } : {}), src: 'pantry', serving: it.serving || '1 serving',
  per: { P: it.label.P, C: it.label.C, F: it.label.F, kcal: it.label.kcal, ...(it.label.fiber != null ? { fiber: it.label.fiber } : {}), ...(it.label.Na != null ? { Na: it.label.Na } : {}) },
  ...(it.label.grams ? { grams: it.label.grams } : {}), note: 'Your pantry',
});
export const fromMine = (o: AiOption): Candidate => ({
  key: `mine:${o.key}`, name: o.name, src: 'mine', serving: '1 meal',
  per: { P: o.P, C: o.C, F: o.F, kcal: Math.round(kcalOf(o)), ...(o.fiber != null ? { fiber: o.fiber } : {}), ...(o.Na != null ? { Na: o.Na } : {}) },
  ...(o.grams ? { grams: o.grams } : {}), note: 'My meals',
});
export const fromRecent = (f: LoggedFood): Candidate => ({
  key: `recent:${f.id}`, name: f.name, ...(f.brand ? { brand: f.brand } : {}), src: f.src, serving: f.amount || '1 serving',
  per: { P: f.P, C: f.C, F: f.F, kcal: f.kcal, ...(f.fiber != null ? { fiber: f.fiber } : {}), ...(f.Na != null ? { Na: f.Na } : {}) }, note: 'Logged lately',
});

/** A food from the team server's search or barcode lookup. */
export interface FoundFood { name: string; brand: string; upc?: string; serving: string; source?: string; label?: Label; measures?: { text: string; grams: number }[] }
export function fromFound(f: FoundFood & { label: Label }, i = 0): Candidate {
  const src: LoggedFood['src'] = f.source === 'Open Food Facts' ? 'off' : 'usda';
  return {
    key: `${src}:${f.upc || ''}:${f.name}:${i}`, name: f.name, ...(f.brand ? { brand: f.brand } : {}), src, serving: f.serving || '1 serving',
    per: { P: f.label.P, C: f.label.C, F: f.label.F, kcal: f.label.kcal, ...(f.label.fiber != null ? { fiber: f.label.fiber } : {}), ...(f.label.Na != null ? { Na: f.label.Na } : {}) },
    ...(f.label.grams ? { grams: f.label.grams } : {}), ...(f.measures?.length ? { measures: f.measures } : {}),
    note: f.source === 'Open Food Facts' ? 'Open Food Facts' : 'USDA FoodData Central',
  };
}

/** Every word typed appears in the name (or brand). */
function matches(q: string, ...text: (string | undefined)[]) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return false;
  const hay = ` ${norm(text.filter(Boolean).join(' '))} `;
  return words.every(w => hay.includes(` ${w}`));
}

/** Foods on this phone that match what was typed: logged lately, own meals, the pantry, then the built-in list. Lately-logged first when nothing is typed. */
export function localFoods(q: string, src: { foods: Record<string, Food>; pantry: PantryItem[]; mine: AiOption[]; recent: LoggedFood[] }, max = 12): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const add = (c: Candidate) => { const k = `${c.name}|${c.serving}`.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(c); } };
  if (!q.trim()) { src.recent.slice(0, max).forEach(f => add(fromRecent(f))); return out; }
  src.recent.filter(f => matches(q, f.name, f.brand)).forEach(f => add(fromRecent(f)));
  src.mine.filter(o => matches(q, o.name)).forEach(o => add(fromMine(o)));
  src.pantry.filter((it): it is PantryItem & { label: Label } => !!it.label && matches(q, it.name, it.brand)).forEach(it => add(fromPantry(it)));
  Object.entries(src.foods).filter(([, f]) => matches(q, f.name, f.plural)).forEach(([id, f]) => add(fromBuiltIn(id, f)));
  return out.slice(0, max);
}

/** How much was eaten: servings, grams or ounces (when the weight is known), or one of the food's measures. */
export type Unit = 'serving' | 'g' | 'oz' | `m${number}`;
export function units(c: Candidate): { id: Unit; label: string }[] {
  const u: { id: Unit; label: string }[] = [{ id: 'serving', label: `× ${c.serving}` }];
  if (c.grams) u.push({ id: 'g', label: 'grams' }, { id: 'oz', label: 'ounces' });
  if (c.grams) (c.measures ?? []).forEach((m, i) => u.push({ id: `m${i}`, label: `× ${m.text}` }));
  return u;
}
/** How many servings that amount is. */
export function servingsOf(c: Candidate, amount: number, unit: Unit): number {
  if (!(amount > 0)) return 0;
  if (unit === 'serving') return amount;
  if (!c.grams) return 0;
  if (unit === 'g') return amount / c.grams;
  if (unit === 'oz') return (amount * 28.35) / c.grams;
  const m = c.measures?.[Number(unit.slice(1))];
  return m ? (amount * m.grams) / c.grams : 0;
}
const r1 = (n: number) => Math.round(n * 10) / 10;
export function amountText(c: Candidate, amount: number, unit: Unit): string {
  const a = formatAmount(amount);
  if (unit === 'serving') return amount === 1 ? c.serving : `${a} × ${c.serving}`;
  if (unit === 'g') return `${r1(amount)} g`;
  if (unit === 'oz') return `${r1(amount)} oz`;
  const m = c.measures?.[Number(unit.slice(1))];
  return m ? `${amount === 1 ? '' : `${a} × `}${m.text}` : '';
}
/** The food as logged: numbers for the amount eaten. Null when the amount doesn't make sense. */
export function logged(c: Candidate, amount: number, unit: Unit): LoggedFood | null {
  const k = servingsOf(c, amount, unit);
  if (!(k > 0) || k > 50) return null;
  const n = (v: number) => r1(v * k);
  return {
    id: foodId(), name: c.name.slice(0, 60), amount: amountText(c, amount, unit).slice(0, 40), src: c.src, ...(c.brand ? { brand: c.brand } : {}),
    P: n(c.per.P), C: n(c.per.C), F: n(c.per.F), kcal: Math.round(c.per.kcal * k),
    ...(c.per.fiber != null ? { fiber: n(c.per.fiber) } : {}), ...(c.per.Na != null ? { Na: Math.round(c.per.Na * k) } : {}),
  };
}

/** Numbers typed in by hand. Calories follow the macros unless given. */
export function quickFood(name: string, P: number, C: number, F: number, kcal?: number): LoggedFood | null {
  if (![P, C, F].every(v => Number.isFinite(v) && v >= 0) || P + C + F <= 0) return null;
  return { id: foodId(), name: (name.trim() || 'Quick add').slice(0, 60), amount: '', src: 'quick', P: r1(P), C: r1(C), F: r1(F),
    kcal: Math.round(kcal != null && kcal > 0 ? kcal : 4 * P + 4 * C + 9 * F) };
}

/** The same food logged again (a new entry, same amount and numbers). */
export const again = (f: LoggedFood): LoggedFood => {
  const { base: _b, x: _x, ...rest } = f;
  return { ...rest, id: foodId(), ...(f.base ? { amount: f.amount } : {}) };
};

/** A logged food with its amount changed to `x` times what was first logged. Null when x doesn't make sense. */
export function rescale(f: LoggedFood, x: number): LoggedFood | null {
  if (!(x > 0) || x > 50) return null;
  const b = f.base ?? { amount: f.amount, P: f.P, C: f.C, F: f.F, kcal: f.kcal, ...(f.fiber != null ? { fiber: f.fiber } : {}), ...(f.Na != null ? { Na: f.Na } : {}) };
  const n = (v: number) => r1(v * x);
  return {
    ...f, base: b, x,
    amount: x === 1 ? b.amount : `${formatAmount(x)} × ${b.amount || 'serving'}`.slice(0, 40),
    P: n(b.P), C: n(b.C), F: n(b.F), kcal: Math.round(b.kcal * x),
    ...(b.fiber != null ? { fiber: n(b.fiber) } : {}), ...(b.Na != null ? { Na: Math.round(b.Na * x) } : {}),
  };
}

/**
 * An eaten planned meal turned into one logged food per ingredient, so each can be changed or removed.
 * The totals stay the meal's (rounding goes to the biggest ingredient). Without ingredient numbers it becomes one food.
 */
export function mealFoods(o: { name: string; macros: { P: number; C: number; F: number }; detail?: { line: string; P: number; C: number; F: number; fiber?: number; Na?: number; brand?: string }[]; fiber?: number; Na?: number }, mult: number): LoggedFood[] {
  const want = { P: o.macros.P * mult, C: o.macros.C * mult, F: o.macros.F * mult };
  const rows = o.detail?.length ? o.detail : [{ line: o.name, P: o.macros.P, C: o.macros.C, F: o.macros.F, ...(o.fiber != null ? { fiber: o.fiber } : {}), ...(o.Na != null ? { Na: o.Na } : {}) }];
  const foods: LoggedFood[] = rows.map(d => ({
    id: foodId(), name: (rows.length === 1 ? o.name : d.line).slice(0, 60), amount: rows.length === 1 ? (mult === 1 ? '1 meal' : `${formatAmount(mult)} meals`) : (mult === 1 ? '' : `× ${formatAmount(mult)}`),
    src: 'meal', ...(d.brand ? { brand: d.brand } : {}),
    P: r1(d.P * mult), C: r1(d.C * mult), F: r1(d.F * mult), kcal: 0,
    ...(d.fiber != null ? { fiber: r1(d.fiber * mult) } : {}), ...(d.Na != null ? { Na: Math.round(d.Na * mult) } : {}),
  }));
  for (const k of ['P', 'C', 'F'] as const) {
    const diff = want[k] - foods.reduce((a, f) => a + f[k], 0);
    const big = foods.reduce((a, f) => (f[k] > a[k] ? f : a), foods[0]);
    big[k] = r1(Math.max(0, big[k] + diff));
  }
  foods.forEach(f => { f.kcal = Math.round(4 * f.P + 4 * f.C + 9 * f.F); });
  return foods;
}
