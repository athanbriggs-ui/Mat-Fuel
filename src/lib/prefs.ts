// Uses a teammate's answers (favorite foods, foods to avoid, sweet or savory) to order the built-in options.
import type { OptionId, Plan, Profile, Slot } from '../types';
import { fromPantry, pantryHits, type PantryUse } from './pantry';
import { LEAD_UP_DAYS, LEAD_UP_FIBER } from '../config';
import { itemsExtras, kcalOf, optionMacros } from './calc';

/** A teammate's answers, plus their pantry when they've listed one. */
export type Prefs = Pick<Profile, 'favorites' | 'avoid' | 'taste'> & { pantryUse?: PantryUse };

const SWEET = new Set(['banana', 'berries', 'pineapple', 'honey', 'jam', 'choc', 'applesauce', 'sport']);
const SAVORY = new Set(['egg', 'ewhite', 'chicken', 'beef', 'fish', 'salmon', 'tuna', 'turkey', 'potato', 'marinara', 'broccoli', 'gbeans', 'pretzel', 'oil']);

/** Words people type → the foods in the library they mean. */
const SYN: Record<string, string[]> = {
  chicken: ['chicken'], rice: ['rice', 'cor', 'ricecake'], 'rice cake': ['ricecake'], 'cream of rice': ['cor'],
  pasta: ['pasta'], spaghetti: ['pasta', 'marinara'], noodle: ['pasta'], marinara: ['marinara'],
  egg: ['egg', 'ewhite'], 'egg white': ['ewhite'], omelet: ['egg', 'ewhite'], omelette: ['egg', 'ewhite'],
  steak: ['beef'], beef: ['beef'], 'ground beef': ['beef'], burger: ['beef'], hamburger: ['beef'], 'red meat': ['beef'], meat: ['beef', 'chicken', 'turkey'],
  fish: ['fish', 'salmon', 'tuna'], seafood: ['fish', 'salmon', 'tuna'], salmon: ['salmon'], tuna: ['tuna'], cod: ['fish'], tilapia: ['fish'], shrimp: ['fish'],
  turkey: ['turkey'], 'deli meat': ['turkey'], sandwich: ['bread', 'turkey', 'tuna'], sub: ['bread', 'turkey'], toast: ['bread'], bread: ['bread', 'bagel', 'muffin'],
  yogurt: ['gyog'], 'greek yogurt': ['gyog'], 'cottage cheese': ['cottage'], cheese: ['cottage'],
  oatmeal: ['oats'], oat: ['oats'], cereal: ['oats', 'cor'], bagel: ['bagel'], 'english muffin': ['muffin'], muffin: ['muffin'],
  potato: ['potato'], 'sweet potato': ['potato'], fries: ['potato'],
  fruit: ['banana', 'berries', 'pineapple', 'applesauce'], banana: ['banana'], berry: ['berries'], strawberry: ['berries'], blueberry: ['berries'],
  pineapple: ['pineapple'], apple: ['applesauce'], applesauce: ['applesauce'],
  'peanut butter': ['pb'], pb: ['pb'], 'pb&j': ['pb', 'jam', 'bread'], pbj: ['pb', 'jam', 'bread'], jelly: ['jam'], jam: ['jam'], honey: ['honey'],
  milk: ['skim', 'choc'], 'chocolate milk': ['choc'], chocolate: ['choc'],
  shake: ['whey', 'choc', 'skim'], 'protein shake': ['whey'], smoothie: ['whey', 'banana', 'berries'], protein: ['whey'],
  pretzel: ['pretzel'], 'sports drink': ['sport'], gatorade: ['sport'], broccoli: ['broccoli'], 'green bean': ['gbeans'], vegetable: ['broccoli', 'gbeans'], veggie: ['broccoli', 'gbeans'],
};
/** Allergy and "don't eat" words → foods to hide. */
const AVOID_SYN: Record<string, string[]> = {
  peanut: ['pb'], nut: ['pb'], 'tree nut': [], dairy: ['skim', 'choc', 'gyog', 'cottage', 'whey'], lactose: ['skim', 'choc', 'gyog', 'cottage', 'whey'],
  milk: ['skim', 'choc', 'gyog', 'cottage', 'whey'], whey: ['whey'], gluten: ['bread', 'bagel', 'muffin', 'pasta', 'pretzel', 'oats'], wheat: ['bread', 'bagel', 'muffin', 'pasta', 'pretzel'],
  fish: ['fish', 'salmon', 'tuna'], seafood: ['fish', 'salmon', 'tuna'], shellfish: [], egg: ['egg', 'ewhite'], soy: [], pork: [],
  'red meat': ['beef'], vegetarian: ['chicken', 'beef', 'fish', 'salmon', 'tuna', 'turkey'], vegan: ['chicken', 'beef', 'fish', 'salmon', 'tuna', 'turkey', 'egg', 'ewhite', 'skim', 'choc', 'gyog', 'cottage', 'whey', 'honey'],
  ...Object.fromEntries(Object.entries(SYN).filter(([k]) => !['meat', 'protein', 'bread', 'fruit', 'sandwich', 'shake', 'smoothie', 'cheese'].includes(k))),
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z&' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const singular = (s: string) => s.replace(/(ies)$/, 'y').replace(/(oes)$/, 'o').replace(/([^s])s$/, '$1');

/** Splits "peanuts, shellfish and mushrooms" into terms. */
export function terms(text: string): string[] {
  return text.replace(/\band\b|\bor\b|\/|;|\n/gi, ',').split(',').map(norm).filter(t => t.length > 1);
}
function lookup(map: Record<string, string[]>, term: string): string[] | undefined {
  const t = norm(term);
  return map[t] ?? map[singular(t)] ?? map[t.split(' ').map(singular).join(' ')];
}

function optionWords(o: { name: string; items: [string, number][] }, foods: Plan['foods']) {
  return norm([o.name, ...o.items.map(([id]) => `${foods[id]?.name} ${foods[id]?.plural}`)].join(' '));
}

export function optionTaste(o: { items: [string, number][] }, foods: Plan['foods']): 'sweet' | 'savory' {
  let sweet = 0, savory = 0;
  for (const [id, q] of o.items) {
    const f = foods[id]; if (!f) continue;
    const kcal = (4 * f.P + 4 * f.C + 9 * f.F) * q;
    if (SWEET.has(id)) sweet += kcal; else if (SAVORY.has(id)) savory += kcal;
  }
  return sweet > savory ? 'sweet' : 'savory';
}

/** Does this option match any of the teammate's favorite foods? Returns how many favorites it hits. */
export function favoriteHits(o: { name: string; items: [string, number][] }, favorites: string[], foods: Plan['foods']): number {
  const ids = new Set(o.items.map(([id]) => id));
  const words = optionWords(o, foods);
  let hits = 0;
  for (const fav of favorites) {
    const mapped = lookup(SYN, fav);
    if (mapped ? mapped.some(id => ids.has(id)) : wordIn(words, fav)) hits++;
  }
  return hits;
}
/** Whole-word (or word-start, so "egg" finds "eggs") match. */
const wordIn = (words: string, term: string) => {
  const t = singular(norm(term));
  return t.length > 2 && ` ${words}`.includes(` ${t}`);
};

export function isAvoided(o: { name: string; items: [string, number][] }, avoid: string, foods: Plan['foods']): boolean {
  const list = terms(avoid);
  if (!list.length) return false;
  const ids = new Set(o.items.map(([id]) => id));
  const words = optionWords(o, foods);
  return list.some(t => {
    const mapped = lookup(AVOID_SYN, t);
    return (mapped && mapped.some(id => ids.has(id))) || wordIn(words, t);
  });
}
const MEAT = ['chicken', 'beef', 'steak', 'turkey', 'pork', 'bacon', 'ham', 'sausage', 'fish', 'salmon', 'tuna', 'shrimp', 'jerky', 'meat'];
const DAIRY = ['milk', 'yogurt', 'cheese', 'whey', 'casein', 'cream'];
/** Allergy words → words that give a food away in a written-out option. */
const AVOID_TEXT: Record<string, string[]> = {
  nut: ['peanut', 'almond', 'cashew', 'walnut', 'pecan', 'pistachio', 'hazelnut', 'nut butter'],
  'tree nut': ['almond', 'cashew', 'walnut', 'pecan', 'pistachio', 'hazelnut'],
  dairy: DAIRY, lactose: DAIRY, milk: DAIRY,
  gluten: ['bread', 'bagel', 'pasta', 'pretzel', 'wheat', 'tortilla', 'muffin', 'toast', 'noodle', 'cracker', 'cereal', 'oat', 'pancake', 'waffle', 'flour', 'bun'],
  wheat: ['bread', 'bagel', 'pasta', 'pretzel', 'wheat', 'tortilla', 'muffin', 'toast', 'noodle', 'cracker', 'pancake', 'waffle', 'flour', 'bun'],
  shellfish: ['shrimp', 'crab', 'lobster', 'scallop', 'clam', 'mussel', 'oyster'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'trout'],
  seafood: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'trout', 'shrimp', 'crab', 'lobster', 'scallop'],
  soy: ['soy', 'tofu', 'edamame'], pork: ['pork', 'bacon', 'ham', 'sausage', 'pepperoni'],
  'red meat': ['beef', 'steak', 'burger', 'pork', 'lamb'], vegetarian: MEAT, vegan: [...MEAT, ...DAIRY, 'egg', 'honey'],
};
/** For AI options, which only come as text: does it name a food this teammate avoids? */
export function textAvoided(text: string, avoid: string): boolean {
  const words = norm(text);
  return terms(avoid).some(t => wordIn(words, t) || (lookup(AVOID_TEXT, t) || []).some(w => wordIn(words, w)));
}

/** Library options from other day types that fit the same meal (same targets and rules), for more variety. */
const EXTRAS: Record<string, Record<string, OptionId[]>> = {
  practice: { brk: ['lb1', 'lb2', 'lb3'], lun: ['ll1'], din: ['ld1b', 'ld2b', 'ld3b'], eve: ['le1b'] },
  lift: { brk: ['lb1', 'lb2', 'lb3'], lun: ['ll1'], din: ['ld1b', 'ld2b', 'ld3b'], eve: ['le1b'] },
  break: { din: ['ld1', 'ld2', 'ld3', 'ld4'], eve: ['le1', 'le2'] },
};

export interface PoolResult { ids: OptionId[]; hidden: number }

/**
 * Every built-in option for a meal, best fit for this teammate first; avoided foods left out.
 * With a pantry, options made from it rank higher; with "pantry only", the rest are left out too.
 */
/** On the days before weigh-in, is this option low enough in fiber for its share of a day under LEAD_UP_FIBER g?
 *  Fiber per calorie, against SPEC.md's 1,700-calorie day, so it holds at any portion size. */
export function lowFiber(id: OptionId, plan: Plan): boolean {
  const o = plan.options[id];
  const k = kcalOf(optionMacros(o, plan.foods));
  return k > 0 && itemsExtras(o.items, plan.foods).fiber / k <= LEAD_UP_FIBER / LEAD_UP_REF_KCAL;
}
const LEAD_UP_REF_KCAL = 1700;

export function rankedPool(dayId: string, slot: Pick<Slot, 'id' | 'options'> & { light?: boolean }, prof: Prefs, plan: Plan): PoolResult {
  // the days before weigh-in (and before an after-school weigh-in): low-fiber options first, whatever else fits
  const leadUp = LEAD_UP_DAYS.includes(dayId) && (dayId !== 'dual' || !!slot.light);
  const all = [...new Set([...slot.options, ...(EXTRAS[dayId]?.[slot.id] ?? [])])].filter(id => plan.options[id]);
  const own = new Set(slot.options);
  const scored = all.map((id, i) => {
    const o = plan.options[id];
    const fav = favoriteHits(o, prof.favorites, plan.foods);
    const taste = prof.taste === 'both' ? 0 : optionTaste(o, plan.foods) === prof.taste ? 1 : 0;
    const pu = prof.pantryUse;
    const inPantry = !!pu?.count && fromPantry(o, pu);
    const pantry = pu?.count ? (inPantry ? 3 : 0) + pantryHits(o, pu) * 0.5 : 0;
    return { id, i, own: own.has(id), avoided: isAvoided(o, prof.avoid, plan.foods) || (!!pu?.only && !inPantry), score: fav * 2 + taste + pantry,
      low: leadUp ? lowFiber(id, plan) : true };
  });
  const kept = scored.filter(s => !s.avoided);
  kept.sort((a, b) => Number(b.low) - Number(a.low) || b.score - a.score || Number(b.own) - Number(a.own) || a.i - b.i);
  return { ids: kept.map(s => s.id), hidden: scored.length - kept.length };
}

export const prefSignature = (p: Pick<Profile, 'favorites' | 'avoid' | 'taste'> & Partial<Pick<Profile, 'pantry'>>) =>
  JSON.stringify([p.favorites.map(norm).sort(), norm(p.avoid), p.taste, !!p.pantry?.only]);

/** "chicken alfredo, mangos\nmom's lasagna" → ['chicken alfredo', 'mangos', "mom's lasagna"] */
export const splitFavorites = (text: string) =>
  text.split(/,|\n|;/).map(t => t.trim().slice(0, 40)).filter(Boolean).slice(0, 20);

export const FAVORITE_CHOICES = [
  'Chicken', 'Rice', 'Pasta', 'Eggs', 'Steak', 'Burgers', 'Fish', 'Turkey sandwiches', 'Greek yogurt', 'Oatmeal',
  'Bagels', 'Potatoes', 'Fruit', 'Peanut butter', 'Smoothies', 'Tacos', 'Pizza', 'Burritos', 'Chocolate milk', 'Pancakes',
];
