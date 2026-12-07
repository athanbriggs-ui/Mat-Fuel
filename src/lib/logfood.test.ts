import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { amountText, fromFound, localFoods, logged, quickFood, servingsOf, units } from './logfood';
import { streakOf } from './dayplan';
import type { LoggedFood, PantryItem } from '../types';

const pantry: PantryItem[] = [{ id: 'p1', name: 'Protein bar', brand: 'Quest', category: 'snacks', source: 'scan', added: '2026-12-01', serving: '1 bar (60 g)',
  label: { P: 21, C: 22, F: 8, kcal: 200, grams: 60 } }];
const recent: LoggedFood[] = [{ id: 'r1', name: 'Banana bread', amount: '1 slice', P: 3, C: 30, F: 8, kcal: 200, src: 'off' }];

describe('finding a food to log', () => {
  const src = { foods: plan.foods, pantry, mine: [], recent };
  it('with nothing typed: foods logged lately', () => {
    expect(localFoods('', src).map(c => c.name)).toEqual(['Banana bread']);
  });
  it('every word has to match; lately-logged first, then the pantry, then built-in foods', () => {
    const r = localFoods('banana', src);
    expect(r[0].name).toBe('Banana bread');
    expect(r.some(c => c.src === 'food' && /banana/.test(c.name))).toBe(true);
    expect(localFoods('quest bar', src)[0]).toMatchObject({ src: 'pantry', brand: 'Quest', grams: 60 });
    expect(localFoods('zebra', src)).toEqual([]);
  });
});

describe('how much was eaten', () => {
  const bar = localFoods('quest', { foods: {}, pantry, mine: [], recent: [] })[0];
  it('servings, grams or ounces', () => {
    expect(servingsOf(bar, 1.5, 'serving')).toBe(1.5);
    expect(servingsOf(bar, 30, 'g')).toBe(0.5);
    expect(units(bar).map(u => u.id)).toEqual(['serving', 'g', 'oz']);
    expect(logged(bar, 30, 'g')).toMatchObject({ name: 'Protein bar', amount: '30 g', P: 10.5, kcal: 100, src: 'pantry' });
    expect(logged(bar, 2, 'serving')?.amount).toBe('2 × 1 bar (60 g)');
    expect(logged(bar, 0, 'serving')).toBeNull();
  });
  it('a USDA food per 100 g, with its common measures', () => {
    const c = fromFound({ name: 'Banana, raw', brand: '', serving: '100 g', source: 'USDA', label: { P: 1.1, C: 22.8, F: 0.3, kcal: 89, grams: 100 },
      measures: [{ text: '1 medium', grams: 118 }] });
    expect(units(c).map(u => u.id)).toEqual(['serving', 'g', 'oz', 'm0']);
    const f = logged(c, 1, 'm0')!;
    expect(f).toMatchObject({ amount: '1 medium', kcal: 105, src: 'usda' });
    expect(amountText(c, 2, 'm0')).toBe('2 × 1 medium');
  });
  it('quick numbers: calories follow the macros unless typed', () => {
    expect(quickFood('', 10, 20, 5)).toMatchObject({ name: 'Quick add', kcal: 165, src: 'quick' });
    expect(quickFood('Shake', 30, 10, 2, 190)?.kcal).toBe(190);
    expect(quickFood('x', 0, 0, 0)).toBeNull();
  });
});

describe('streak', () => {
  it('counts days in a row, and today still counts while it’s going', () => {
    expect(streakOf(['2026-12-05', '2026-12-06'], '2026-12-07')).toBe(2);
    expect(streakOf(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-07')).toBe(3);
    expect(streakOf(['2026-12-04', '2026-12-06'], '2026-12-07')).toBe(1);
    expect(streakOf(['2026-12-04'], '2026-12-07')).toBe(0);
    expect(streakOf(['2026-11-30', '2026-12-01'], '2026-12-01')).toBe(2);
  });
});
