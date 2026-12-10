// The pantry: what a wrestler has at home, and which built-in foods it covers.
// Optional. With "pantry only" on, meal ideas use only what's listed here (plus a few basics like salt and oil).
import type { OptionId, PantryCategory, PantryItem, Plan } from '../types';

export const CATEGORIES: { id: PantryCategory; label: string }[] = [
  { id: 'protein', label: 'Protein' },
  { id: 'grains', label: 'Grains and starches' },
  { id: 'produce', label: 'Fruits and vegetables' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'snacks', label: 'Snacks and sweets' },
  { id: 'drinks', label: 'Drinks' },
  { id: 'other', label: 'Other' },
];

/** Built-in foods everyone is assumed to have. */
export const BASIC_FOODS = new Set(['oil']);

/** Pantry words → the built-in food they cover: [food id, matches, unless]. */
const MATCH: [string, RegExp, RegExp?][] = [
  ['ewhite', /\begg whites?\b|\bliquid eggs?\b|\begg beaters\b/],
  ['egg', /\beggs?\b/, /\begg (whites?|noodles?)\b|\bliquid eggs?\b|\beaster\b/],
  ['whey', /\bwhey\b|\bprotein powder\b/],
  ['choc', /\bchocolate milk\b/],
  ['skim', /\bmilk\b/, /\bchocolate\b|\balmond\b|\boat\b|\bsoy\b|\bcoconut\b|\brice milk\b|\bcondensed\b|\bevaporated\b|\bpowder/],
  ['banana', /\bbananas?\b/, /\bchips?\b|\bbread\b/],
  ['berries', /\bberr(y|ies)\b|\bstrawberr|\bblueberr|\braspberr|\bblackberr/, /\bcereal\b|\bjam\b|\bjelly\b|\bbar\b/],
  ['pineapple', /\bpineapples?\b/],
  ['honey', /\bhoney\b/, /\bnut\b|\bgraham\b|\bham\b|\bmustard\b/],
  ['jam', /\bjam\b|\bjelly\b|\bpreserves\b|\bfruit spread\b/],
  ['cor', /\bcream of rice\b/],
  ['ricecake', /\brice cakes?\b/],
  ['rice', /\brice\b/, /\bcream of rice\b|\brice cakes?\b|\bkrispies\b|\bcrispy rice\b|\brice milk\b|\bvinegar\b|\bcereal\b/],
  ['bagel', /\bbagels?\b/, /\bchips?\b|\bbites?\b/],
  ['muffin', /\benglish muffins?\b/],
  ['bread', /\bbread\b|\btoast\b|\bsandwich (bread|slices)\b/, /\bcrumbs?\b|\bbanana bread\b|\bgarlic bread\b|\bflat ?bread\b|\bcorn ?bread\b|\bfrench toast\b/],
  ['oats', /\boats?\b|\boatmeal\b/, /\boat milk\b|\bcheerios\b/],
  ['pretzel', /\bpretzels?\b/],
  ['applesauce', /\bapple ?sauce\b/],
  ['gyog', /\bgreek\b.*\byog(h)?urt\b|\bskyr\b|\bicelandic\b.*\byog(h)?urt\b/],
  ['cottage', /\bcottage cheese\b/],
  ['pb', /\bpeanut butter\b/, /\bcups?\b|\bcookies?\b|\bcrackers?\b|\bpretzels?\b/],
  ['chicken', /\bchicken\b/, /\bbroth\b|\bstock\b|\bsoup\b|\bbouillon\b|\bnuggets?\b|\bseasoning\b|\bramen\b/],
  ['beef', /\bground beef\b|\bhamburger\b|\bbeef\b|\bsteaks?\b|\bsirloin\b/, /\bjerky\b|\bbroth\b|\bstock\b|\bbouillon\b|\bramen\b|\bsticks?\b/],
  ['fish', /\bcod\b|\btilapia\b|\bwhite ?fish\b|\bhalibut\b|\bpollock\b|\bhaddock\b|\bswai\b|\bflounder\b/, /\bsticks?\b/],
  ['salmon', /\bsalmon\b/],
  ['tuna', /\btuna\b/],
  ['turkey', /\bturkey\b/, /\bbacon\b|\bjerky\b|\bsticks?\b|\bgravy\b/],
  ['potato', /\bpotato(es)?\b/, /\bchips?\b|\bcrisps\b|\bsalad\b/],
  ['marinara', /\bmarinara\b|\bpasta sauce\b|\bspaghetti sauce\b|\btomato sauce\b/],
  ['pasta', /\bpasta\b|\bspaghetti\b|\bpenne\b|\bmacaroni\b|\bnoodles?\b|\brotini\b|\blinguine\b|\bfettuccine\b|\bziti\b|\bfarfalle\b|\brigatoni\b/, /\bsauce\b|\bsalad\b|\bcheese\b.*\bdinner\b/],
  ['broccoli', /\bbroccoli\b/],
  ['gbeans', /\bgreen beans?\b|\bstring beans?\b/],
  ['oil', /\boil\b|\bcooking spray\b/],
  ['sport', /\bgatorade\b|\bpowerade\b|\bsports? drinks?\b|\bbody ?armor\b|\belectrolyte drink/],
];

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9&' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The built-in foods a pantry item covers ("Great Value Long Grain White Rice" → rice). */
export function foodsIn(name: string): string[] {
  const t = ` ${norm(name)} `;
  return MATCH.filter(([, yes, no]) => yes.test(t) && !(no && no.test(t))).map(([id]) => id);
}

const CAT_FOODS: Record<string, PantryCategory> = {
  egg: 'protein', ewhite: 'protein', whey: 'protein', chicken: 'protein', beef: 'protein', fish: 'protein', salmon: 'protein', tuna: 'protein', turkey: 'protein', pb: 'protein',
  skim: 'dairy', choc: 'dairy', gyog: 'dairy', cottage: 'dairy',
  rice: 'grains', bread: 'grains', bagel: 'grains', muffin: 'grains', oats: 'grains', cor: 'grains', pasta: 'grains', potato: 'grains',
  banana: 'produce', berries: 'produce', pineapple: 'produce', applesauce: 'produce', broccoli: 'produce', gbeans: 'produce',
  ricecake: 'snacks', pretzel: 'snacks', honey: 'snacks', jam: 'snacks', marinara: 'other', oil: 'other', sport: 'drinks',
};
const CAT_WORDS: [PantryCategory, RegExp][] = [
  ['drinks', /\bjuice\b|(?<!baking )\bsoda\b|\bwater\b|\bdrink\b|\btea\b|\bcoffee\b|\blemonade\b/],
  ['grains', /\bcereal\b|\bcheerios\b|\bchex\b|\bflakes\b|\bgranola\b|\bkrispies\b|\btortillas?\b|\bcrackers?\b|\bflour\b|\bbuns?\b|\bwaffles?\b|\bpancakes?\b|\bgrits\b|\bquinoa\b|\bmac(aroni)? (and|&) cheese\b/],
  ['dairy', /\bcheese\b|\byog(h)?urt\b|\bmilk\b|\bbutter\b|\bcream\b/],
  ['protein', /\bham\b|\bbacon\b|\bsausage\b|\bpork\b|\bshrimp\b|\btofu\b|\bbeans\b|\bjerky\b|\bmeat\b|\bnuts?\b|\balmonds?\b/],
  ['produce', /\bapples?\b|\boranges?\b|\bgrapes?\b|\bcarrots?\b|\bspinach\b|\blettuce\b|\bcorn\b|\bpeas\b|\btomato(es)?\b|\bonions?\b|\bpeppers?\b|\bavocados?\b|\bfruit\b|\bvegetables?\b|\bmango(es)?\b|\bpeach(es)?\b/],
  ['snacks', /\bchips?\b|\bcookies?\b|\bcandy\b|\bbars?\b|\bpopcorn\b|\bgoldfish\b|\bchocolate\b|\bsyrup\b|\bsugar\b/],
];

export function guessCategory(name: string): PantryCategory {
  const f = foodsIn(name)[0];
  if (f && CAT_FOODS[f]) return CAT_FOODS[f];
  const t = ` ${norm(name)} `;
  return CAT_WORDS.find(([, re]) => re.test(t))?.[0] ?? 'other';
}

export const isCategory = (c: unknown): c is PantryCategory => CATEGORIES.some(x => x.id === c);

let seq = 0;
export const pantryId = () => `p${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Typed text → items: one per line or comma ("chicken breast, rice\n2 boxes pasta"). */
export function splitTyped(text: string): string[] {
  return text.split(/\n|,|;/).map(t => t.trim().replace(/^(?:[-*•]+|\d+[.)])\s*/, '').trim().slice(0, 60)).filter(t => t.length > 1).slice(0, 150);
}

/** Adds items to the pantry, skipping ones already there (same barcode or same name). */
export function mergeItems(have: PantryItem[], add: PantryItem[]): PantryItem[] {
  const out = [...have];
  for (const it of add) {
    const dup = out.findIndex(x => (it.upc && x.upc === it.upc) || norm(x.name) === norm(it.name));
    if (dup >= 0) out[dup] = { ...out[dup], ...it, id: out[dup].id };
    else out.push(it);
  }
  return out.slice(0, 400);
}

export interface PantryUse { have: Set<string>; only: boolean; count: number }
/** What the meal planner needs from the pantry: the built-in foods it covers, and whether to use only those. */
export function pantryUse(items: PantryItem[], only: boolean): PantryUse {
  const have = new Set<string>(BASIC_FOODS);
  const inStock = items.filter(it => !it.out);
  for (const it of inStock) for (const f of foodsIn(it.name)) have.add(f);
  return { have, only: only && inStock.length > 0, count: inStock.length };
}

/** Can this built-in option be made from the pantry? */
export const fromPantry = (o: { items: [string, number][] }, use: Pick<PantryUse, 'have'>) => o.items.every(([id]) => use.have.has(id));
export const pantryHits = (o: { items: [string, number][] }, use: Pick<PantryUse, 'have'>) => o.items.filter(([id]) => use.have.has(id) && !BASIC_FOODS.has(id)).length;

/** Built-in options each meal can make from the pantry, for the pantry screen. */
export function makeable(plan: Plan, use: Pick<PantryUse, 'have'>): OptionId[] {
  return Object.entries(plan.options).filter(([, o]) => fromPantry(o, use)).map(([id]) => id);
}

/** The pantry as the team server gets it: names and label numbers, nothing else. */
export const pantryForAi = (items: PantryItem[]) => items.filter(it => !it.out).slice(0, 120).map(it => ({
  name: it.name.slice(0, 60),
  ...(it.serving ? { serving: it.serving.slice(0, 40) } : {}),
  ...(it.label ? { P: it.label.P, C: it.label.C, F: it.label.F } : {}),
}));

/** EAN-13 / UPC-A / EAN-8 check digit, so a misread barcode isn't looked up. */
export function validBarcode(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const d = code.split('').map(Number), check = d.pop()!;
  const sum = d.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** The serving's weight in grams (ml for drinks), from the label or the serving text ("1 container (170 g)"). */
export function servingGrams(it: Pick<PantryItem, 'serving' | 'label'>): number | null {
  if (it.label?.grams && it.label.grams > 0) return it.label.grams;
  const m = /(\d+(?:\.\d+)?)\s*(g|grams?|ml|mL)\b/.exec(it.serving ?? '');
  if (m) return +m[1];
  const oz = /(\d+(?:\.\d+)?)\s*(?:fl\.?\s*)?oz\b/i.exec(it.serving ?? '');
  return oz ? +oz[1] * 28.35 : null;
}

/**
 * The wrestler's own brands: a pantry item with label numbers (scanned or typed in) replaces the built-in
 * numbers for the food it is, in every meal ("Chobani nonfat Greek yogurt" → Greek yogurt). The newest
 * item wins when two match. A label far off the built-in food (wrong match, typo) is ignored.
 */
export function brandFoods(plan: Plan, items: PantryItem[]): { plan: Plan; used: Record<string, string> } {
  const foods = { ...plan.foods };
  const used: Record<string, string> = {};   // food id → pantry item id
  const newest = [...items].sort((a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : 0));
  for (const it of newest) {
    const l = it.label, sg = servingGrams(it);
    if (!l || !sg) continue;
    for (const id of foodsIn(it.name)) {
      const f = plan.foods[id];
      if (!f || used[id] || BASIC_FOODS.has(id)) continue;
      const k = f.g / sg;
      const P = l.P * k, C = l.C * k, F = l.F * k;
      const kcal = 4 * P + 4 * C + 9 * F, base = 4 * f.P + 4 * f.C + 9 * f.F;
      if (base > 0 && (kcal < base / 3 || kcal > base * 3)) continue;
      const r = (n: number) => Math.round(n * 100) / 100;
      foods[id] = {
        ...f, P: r(P), C: r(C), F: r(F),
        fiber: l.fiber != null ? r(l.fiber * k) : f.fiber, Na: l.Na != null ? Math.round(l.Na * k) : f.Na,
        brand: (it.brand && !norm(it.name).includes(norm(it.brand)) ? `${it.brand} ${it.name}` : it.name).slice(0, 60),
      };
      used[id] = it.id;
    }
  }
  return { plan: Object.keys(used).length ? { ...plan, foods } : plan, used };
}
