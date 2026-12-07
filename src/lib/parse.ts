// Counts a typed meal ("2 eggs", "1 cup rice", "½ banana") against the built-in food list, with no AI.
import type { FoodId, Plan } from '../types';
import { itemsDetail, itemsExtras } from './calc';

/** Words people write → library food. The longest match in a line wins. */
const ALIASES: [string, FoodId][] = ([
  ['egg whites', 'ewhite'], ['egg white', 'ewhite'], ['liquid egg', 'ewhite'], ['egg', 'egg'],
  ['whey', 'whey'], ['protein powder', 'whey'], ['protein shake', 'whey'],
  ['chocolate milk', 'choc'], ['skim milk', 'skim'], ['milk', 'skim'],
  ['banana', 'banana'], ['strawberries', 'berries'], ['blueberries', 'berries'], ['raspberries', 'berries'], ['berries', 'berries'],
  ['pineapple', 'pineapple'], ['honey', 'honey'], ['jelly', 'jam'], ['jam', 'jam'],
  ['cream of rice', 'cor'], ['rice cake', 'ricecake'], ['rice', 'rice'],
  ['english muffin', 'muffin'], ['bagel', 'bagel'], ['toast', 'bread'], ['bread', 'bread'],
  ['oatmeal', 'oats'], ['oats', 'oats'], ['pretzel', 'pretzel'], ['applesauce', 'applesauce'],
  ['greek yogurt', 'gyog'], ['yogurt', 'gyog'], ['cottage cheese', 'cottage'], ['peanut butter', 'pb'], ['pb', 'pb'],
  ['chicken', 'chicken'], ['ground beef', 'beef'], ['beef', 'beef'], ['steak', 'beef'],
  ['salmon', 'salmon'], ['tuna', 'tuna'], ['tilapia', 'fish'], ['cod', 'fish'], ['white fish', 'fish'], ['fish', 'fish'],
  ['turkey', 'turkey'], ['potato', 'potato'], ['potatoes', 'potato'],
  ['spaghetti', 'pasta'], ['noodles', 'pasta'], ['pasta', 'pasta'], ['marinara', 'marinara'], ['pasta sauce', 'marinara'], ['spaghetti sauce', 'marinara'],
  ['broccoli', 'broccoli'], ['green beans', 'gbeans'], ['olive oil', 'oil'],
  ['gatorade', 'sport'], ['powerade', 'sport'], ['sports drink', 'sport'],
] as [string, FoodId][]).sort((a, b) => b[0].length - a[0].length);

/** unit word → [the food-list unit, how many of it] */
const UNITS: Record<string, ['cup' | 'oz' | 'tbsp' | 'tsp' | 'g', number]> = {
  cup: ['cup', 1], cups: ['cup', 1], oz: ['oz', 1], ounce: ['oz', 1], ounces: ['oz', 1], lb: ['oz', 16], lbs: ['oz', 16], pound: ['oz', 16], pounds: ['oz', 16],
  tbsp: ['tbsp', 1], tablespoon: ['tbsp', 1], tablespoons: ['tbsp', 1], tbs: ['tbsp', 1], tsp: ['tsp', 1], teaspoon: ['tsp', 1], teaspoons: ['tsp', 1],
  g: ['g', 1], gram: ['g', 1], grams: ['g', 1], kg: ['g', 1000], ml: ['g', 1], milliliters: ['g', 1],
};
const TSP: Record<string, number> = { tsp: 1, tbsp: 3, cup: 48 };
/** A count with no unit ("3 egg whites", "2 chicken breasts"), in the food list's unit. Others count as servings. */
const EACH: Partial<Record<FoodId, number>> = { ewhite: 0.125, chicken: 6, beef: 4, fish: 4, salmon: 4, turkey: 1, sport: 20 };
const UNICODE: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

/** "1 1/2", "1½", "½", "0.5", "a", "an" at the start of a line → number and the rest of the line. */
export function readAmount(line: string): { amount: number | null; rest: string } {
  const s = line.trim().replace(/^[-•*]\s*/, '');
  let m: RegExpExecArray | null, amount: number | null = null;
  if ((m = /^(\d+)\s+(\d+)\/(\d+)/.exec(s))) amount = +m[1] + +m[2] / +m[3];
  else if ((m = /^(\d+)\/(\d+)/.exec(s))) amount = +m[1] / +m[2];
  else if ((m = /^(\d+(?:\.\d+)?)?\s*([¼½¾⅓⅔⅛])/.exec(s))) amount = (m[1] ? +m[1] : 0) + UNICODE[m[2]];
  else if ((m = /^(\d+(?:\.\d+)?)/.exec(s))) amount = +m[1];
  else if ((m = /^(a|an|one)\b/i.exec(s))) amount = 1;
  return { amount, rest: m ? s.slice(m[0].length).trim() : s };
}

export interface ParsedLine { line: string; food?: FoodId; q?: number }

export function parseLine(line: string, foods: Plan['foods']): ParsedLine {
  const { amount, rest } = readAmount(line);
  const first = rest.split(/\s+/)[0]?.toLowerCase().replace(/[.,]$/, '') ?? '';
  const unit = UNITS[first];
  const lower = ` ${rest.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ')} `;
  const hit = ALIASES.find(([a]) => lower.includes(` ${a} `) || lower.includes(` ${a}s `) || lower.includes(` ${a}es `));
  if (!hit) return { line };
  const id = hit[1], f = foods[id];
  let n = amount ?? (f.unit ? f.per : 1);   // no amount: one usual serving
  if (!unit && f.unit && amount != null) n = amount * (EACH[id] ?? f.per);
  if (unit) {
    const [u, times] = unit;
    n *= times;
    // by weight works for every food: "150 g rice", "200 ml milk", "6 oz potato", "100 g banana"
    if (u === 'g') return { line, food: id, q: +(n / f.g).toFixed(4) };
    if (u === 'oz' && f.unit !== 'oz') return { line, food: id, q: +((n * (f.liquid ? 29.57 : 28.35)) / f.g).toFixed(4) };
    if (!f.unit) return { line };                             // "1 cup eggs": can't count that
    else if (u !== f.unit) {
      if (!TSP[u] || !TSP[f.unit]) return { line };
      n = (n * TSP[u]) / TSP[f.unit];
    }
  }
  return { line, food: id, q: +(n / f.per).toFixed(4) };
}

/** Splits a typed meal into ingredient lines. */
export const mealLines = (text: string) =>
  text.split(/\n|,|;|\+|\band\b|\bwith\b/i).map(l => l.trim()).filter(l => l.length > 1);

/** Totals for the lines the food list knows, plus the lines it doesn't. */
export function countMeal(text: string, foods: Plan['foods']) {
  const parsed = mealLines(text).map(l => parseLine(l, foods));
  let P = 0, C = 0, F = 0, g = 0;
  const counted: [string, number][] = [];
  for (const p of parsed) if (p.food && p.q) { const f = foods[p.food]; P += f.P * p.q; C += f.C * p.q; F += f.F * p.q; g += f.g * p.q; counted.push([p.food, p.q]); }
  const unknown = parsed.filter(p => !p.food).map(p => p.line);
  // weight, fiber and sodium only when every line was counted
  return { P, C, F, lines: parsed.map(p => p.line), unknown,
    ...(unknown.length ? {} : { grams: Math.round(g), ...itemsExtras(counted, foods), detail: itemsDetail(counted, foods).map((d, i) => ({ ...d, line: parsed.filter(p => p.food && p.q)[i].line })) }) };
}

/**
 * Fiber and sodium for a meal that came without them (older Gemini ideas, meals saved before these numbers
 * existed, or an older team server): counted from the food list, line by line. `skipped` lines aren't on it.
 */
export function estimateExtras(lines: string[], foods: Plan['foods']) {
  const parsed = lines.map(l => parseLine(l, foods));
  const counted = parsed.filter(p => p.food && p.q);
  const items = counted.map(p => [p.food!, p.q!] as [string, number]);
  const r = (n: number) => Math.round(n * 10) / 10;
  return {
    ...itemsExtras(items, foods),
    detail: parsed.map(p => {
      if (!p.food || !p.q) return { line: p.line, P: 0, C: 0, F: 0 };
      const f = foods[p.food], q = p.q;
      return { line: p.line, P: r(f.P * q), C: r(f.C * q), F: r(f.F * q), fiber: r(f.fiber * q), Na: Math.round(f.Na * q) };
    }),
    skipped: parsed.length - counted.length,
  };
}
