import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import type { PantryItem } from '../types';
import { dayExtras, itemsExtras } from './calc';
import { libraryOption } from './options';
import { brandFoods, servingGrams } from './pantry';
import { countMeal } from './parse';
import type { ScaledSlot } from './scale';

const slot = { portion: 1 } as ScaledSlot;
const item = (o: Partial<PantryItem>): PantryItem => ({ id: 'p1', name: 'Plain nonfat Greek yogurt', category: 'dairy', source: 'scan', added: '2026-12-01', ...o });

describe('fiber and sodium', () => {
  it('every built-in food has them', () => {
    for (const [id, f] of Object.entries(plan.foods)) {
      expect(f.fiber, id).toBeGreaterThanOrEqual(0);
      expect(f.Na, id).toBeGreaterThanOrEqual(0);
    }
  });
  it('a built-in meal adds them up, with each ingredient in the details', () => {
    const o = libraryOption('b1', slot, plan)!;   // 2 eggs, egg whites, 1 slice bread, banana
    expect(o.fiber).toBeCloseTo(0.7 + 3.1, 1);
    expect(o.Na).toBe(140 + 2 * 100 + 130 + 1);
    expect(o.detail!.map(d => d.line)).toEqual(o.lines);
  });
  it('the day adds them up, counting a meal eaten twice twice', () => {
    const slots = [{ id: 'a', mult: 1 }, { id: 'b', mult: 2 }, { id: 'c', mult: 1 }, { id: 'd', mult: 1 }];
    expect(dayExtras(slots, { a: { fiber: 3, Na: 200 }, b: { fiber: 1, Na: 100 }, c: {} })).toEqual({ fiber: 5, Na: 400, missing: 1, any: true });
    expect(dayExtras(slots, {}).any).toBe(false);
  });
  it('a typed meal from the food list counts them', () => {
    const c = countMeal('2 eggs\n1 banana', plan.foods);
    expect(c).toMatchObject({ fiber: 3.1, Na: 141 });
    expect(itemsExtras([['egg', 2]], plan.foods)).toEqual({ fiber: 0, Na: 140 });
  });
});

describe('your brands', () => {
  it('serving weight from the label or the serving text', () => {
    expect(servingGrams({ serving: '1 container (170 g)' })).toBe(170);
    expect(servingGrams({ serving: '3/4 cup', label: { kcal: 1, P: 0, C: 0, F: 0, grams: 170 } })).toBe(170);
    expect(servingGrams({ serving: '1 cup' })).toBeNull();
  });
  it('a pantry yogurt with its label replaces the built-in Greek yogurt numbers', () => {
    const yog = item({ brand: 'Fage', serving: '1 container (170 g)', label: { kcal: 90, P: 18, C: 5, F: 0, fiber: 0, Na: 65 } });
    const { plan: mine, used } = brandFoods(plan, [yog]);
    expect(used).toEqual({ gyog: 'p1' });
    const g = mine.foods.gyog;   // 227 g in the plan's cup
    expect(g.P).toBeCloseTo(18 * 227 / 170, 1);
    expect(g.Na).toBe(Math.round(65 * 227 / 170));
    expect(g.brand).toBe('Fage Plain nonfat Greek yogurt');
    expect(plan.foods.gyog.brand).toBeUndefined();   // the built-in plan is untouched
    const o = libraryOption('b3', slot, mine)!;
    expect(o.detail!.find(d => d.brand)?.brand).toBe('Fage Plain nonfat Greek yogurt');
    expect(o.macros.P).not.toBeCloseTo(libraryOption('b3', slot, plan)!.macros.P, 0);
  });
  it('the newest label wins; no label or no serving weight changes nothing; nonsense is ignored', () => {
    const a = item({ id: 'old', serving: '170 g', label: { kcal: 90, P: 18, C: 5, F: 0 }, added: '2026-11-01' });
    const b = item({ id: 'new', serving: '150 g', label: { kcal: 120, P: 15, C: 7, F: 3 }, added: '2026-12-05' });
    expect(brandFoods(plan, [a, b]).used.gyog).toBe('new');
    expect(brandFoods(plan, [item({})]).plan).toBe(plan);
    expect(brandFoods(plan, [item({ serving: '1 cup', label: { kcal: 90, P: 18, C: 5, F: 0 } })]).plan).toBe(plan);
    expect(brandFoods(plan, [item({ serving: '5 g', label: { kcal: 900, P: 90, C: 50, F: 30 } })]).used).toEqual({});
  });
});

describe('meals that came without fiber and sodium', () => {
  it('Gemini ideas and own meals get them from the food list, so the day still adds up', async () => {
    const { resolve } = await import('./options');
    const ai = { 'ai:x': { key: 'ai:x', name: 'Chicken bowl', lines: ['150 g (5.3 oz) cooked chicken breast', '1 cup white rice', '30 g cheddar cheese'], P: 50, C: 45, F: 8, why: '' } };
    const o = resolve('ai:x', slot, plan, ai)!;
    expect(o.fiber).toBe(0.6);
    expect(o.Na).toBeGreaterThan(100);
    expect(o.estimated).toBe(1);
    expect(dayExtras([{ id: 'a', mult: 1 }], { a: o }).missing).toBe(0);
  });
  it('numbers the server sent are kept', async () => {
    const { resolve } = await import('./options');
    const ai = { 'ai:y': { key: 'ai:y', name: 'Toast', lines: ['2 slices bread'], P: 4, C: 26, F: 2, why: '', fiber: 6, Na: 300 } };
    expect(resolve('ai:y', slot, plan, ai)).toMatchObject({ fiber: 6, Na: 300 });
    expect(resolve('ai:y', slot, plan, ai)!.estimated).toBeUndefined();
  });
});

describe('the day adds up logged foods too', () => {
  it('a logged food without fiber or sodium is counted from the food list when it is on it', async () => {
    const { planDay, eaten } = await import('./dayplan');
    const { emptyProfile } = await import('./profile');
    const prof = { ...emptyProfile(), weight: 145, goalWeight: 141 };
    const dp = planDay('2026-12-07', prof);
    const s = dp.slots[0].id;
    const e = eaten(dp, { sel: {}, foods: { [s]: [
      { id: 'a', name: 'banana', amount: '1 medium', P: 1, C: 27, F: 0, kcal: 112, src: 'quick' },
      { id: 'b', name: 'Mystery bar', amount: '', P: 10, C: 20, F: 5, kcal: 165, src: 'quick' },
    ] } } as never, {});
    expect(e.extras).toMatchObject({ fiber: 3.1, Na: 1, missing: 1, any: true });
  });
});
