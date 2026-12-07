import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { bandText, carbTiming, dayTarget, dayTotals, formatAmount, ingredientText, itemsGrams, optionMacros, proteinBand, status, weightText } from './calc';

const r = (m: { P: number; C: number; F: number; kcal: number }) => [Math.round(m.P), Math.round(m.C), Math.round(m.F), Math.round(m.kcal)];

describe('option macros', () => {
  it('b1 = 28 P / 42 C / 11 F / 379 kcal', () => expect(r(optionMacros(plan.options.b1, plan.foods))).toEqual([28, 42, 11, 379]));
  it('mz1 = 50 P / 68 C / 10 F / 559 kcal', () => expect(r(optionMacros(plan.options.mz1, plan.foods))).toEqual([50, 68, 10, 559]));
  it('t2 = chicken & rice', () => expect(r(optionMacros(plan.options.t2, plan.foods))).toEqual([39, 45, 4, 372]));
  it('calories are 4P + 4C + 9F', () => {
    const m = optionMacros(plan.options.d3, plan.foods);
    expect(m.kcal).toBeCloseTo(4 * m.P + 4 * m.C + 9 * m.F);
  });
  it('throws on an unknown food', () => expect(() => optionMacros({ items: [['nope', 1]] }, plan.foods)).toThrow());
});

describe('amount formatting', () => {
  it.each([[0.25, '¼'], [1.25, '1¼'], [0.5, '½'], [0.33, '⅓'], [0.66, '⅔'], [0.75, '¾'], [2, '2'], [3, '3'], [1.5, '1½'], [0.99, '1'], [2.97, '3']])('%s → %s', (x, s) => {
    expect(formatAmount(x)).toBe(s);
  });
});

describe('ingredient text', () => {
  const f = plan.foods;
  it('weighed foods in grams and ounces', () => {
    expect(ingredientText(f.chicken, 0.75)).toBe('85 g (3 oz) cooked chicken breast');
    expect(ingredientText(f.rice, 1)).toBe('160 g (5.6 oz) cooked white rice');
    expect(ingredientText(f.ewhite, 2)).toBe('120 g (4.2 oz) liquid egg whites');
  });
  it('no cups anywhere', () => {
    for (const food of Object.values(f)) expect(ingredientText(food, 1)).not.toMatch(/\bcups?\b/);
  });
  it('drinks in ml and fluid ounces', () => {
    expect(ingredientText(f.skim, 1)).toBe('240 ml (8.1 fl oz) skim milk');
    expect(ingredientText(f.sport, 1)).toBe('355 ml (12 fl oz) sports drink');
  });
  it('spoon foods keep the spoon next to the grams', () => {
    expect(ingredientText(f.pb, 2)).toBe('30 g (2 tbsp) peanut butter');
    expect(ingredientText(f.oil, 1)).toBe('5 g (1 tsp) olive oil');
  });
  it('counted foods show their weight too, singular at 1 or less', () => {
    expect(ingredientText(f.egg, 2)).toBe('2 large eggs (100 g)');
    expect(ingredientText(f.egg, 1)).toBe('1 large egg (50 g)');
    expect(ingredientText(f.banana, 0.5)).toBe('½ medium banana (60 g)');
    expect(ingredientText(f.whey, 0.5)).toBe('½ scoop whey protein (16 g)');
  });
  it('total weight', () => {
    expect(itemsGrams(plan.options.d1.items, f)).toBe(115 + 160 + 90 + 5);
    expect(weightText(370)).toBe('370 g · 13 oz');
  });
});

describe('day math', () => {
  const practice = plan.days[0];
  it('unselected slots count as zero, mult applies', () => {
    const match = plan.days.find(d => d.id === 'match')!;
    const t = dayTotals(match.slots, { mb: { P: 1, C: 27, F: 0 } });
    expect([t.P, t.C, t.F]).toEqual([2, 54, 0]);
  });
  it('carb timing: anywhere from 60:40 to 70:30 is on target', () => {
    const at = (b: number) => carbTiming(practice.slots, { brk: { P: 0, C: b, F: 0 }, post: { P: 0, C: 100 - b, F: 0 } });
    expect(at(70).beforePct).toBe(70);
    expect([at(70).ok, at(65).ok, at(60).ok]).toEqual([true, true, true]);
    expect([at(72).ok, at(58).ok, at(50).ok]).toEqual([false, false, false]);
  });
  it('day target sums slot × mult', () => expect(dayTarget(practice.slots).P).toBe(128));
});

describe('status color', () => {
  it('neutral at 0', () => expect(status(0, 100)).toBe('neutral'));
  it('ok within ±10%', () => { expect(status(90, 100)).toBe('ok'); expect(status(110, 100)).toBe('ok'); });
  it('under / over', () => { expect(status(89, 100)).toBe('under'); expect(status(111, 100)).toBe('over'); });
  it('protein: ±10%, or only 4 g under when coming down big', () => {
    expect(status(116, 128, proteinBand(128, false))).toBe('ok');
    expect(status(114, 128, proteinBand(128, false))).toBe('under');
    expect(status(124, 128, proteinBand(128, true))).toBe('ok');
    expect(status(123, 128, proteinBand(128, true))).toBe('under');
    expect(status(140, 128, proteinBand(128, true))).toBe('ok');
    expect(status(142, 128, proteinBand(128, true))).toBe('over');
    expect(bandText(proteinBand(128, true))).toBe('124–140');
    expect(bandText(proteinBand(128, false))).toBe('116–140');
  });
});

describe('light on the scale', () => {
  it('sorts the lightest meals first, unknown weights last', async () => {
    const { lightestFirst } = await import('./calc');
    const o = (name: string, grams: number | undefined, kcal: number) => ({ name, grams, macros: { kcal } });
    expect(lightestFirst([o('bowl', 400, 400), o('mine', undefined, 400), o('bagel', 170, 390)]).map(x => x.name)).toEqual(['bagel', 'bowl', 'mine']);
  });
  it('every meal before weigh-in weighs at most 75 g per 100 calories', async () => {
    const { plan } = await import('../data/plan');
    const { dayType } = await import('./schedule');
    const slots = [...dayType('t1', plan).slots, ...dayType('dual', plan).slots.filter(s => s.light)];
    expect(slots.length).toBe(8);
    for (const s of slots) for (const id of s.options) {
      const items = plan.options[id].items;
      let g = 0, k = 0;
      for (const [f, q] of items) { const food = plan.foods[f]; g += food.g * q; k += (4 * food.P + 4 * food.C + 9 * food.F) * q; }
      expect((g / k) * 100, id).toBeLessThanOrEqual(75);
    }
  });
});

describe('the 3 days before weigh-in: under 5 g of fiber (Wrestling Nutrition guide)', () => {
  it('the day before weigh-in stays at or under 5 g even with the highest-fiber picks', async () => {
    const { plan } = await import('../data/plan');
    const { itemsExtras } = await import('./calc');
    const d = plan.days.find(x => x.id === 't1')!;
    const most = d.slots.reduce((a, s) => a + Math.max(...s.options.map(o => itemsExtras(plan.options[o].items, plan.foods).fiber)) * s.mult, 0);
    expect(most).toBeLessThanOrEqual(5);
  });
  it('lists the lowest-fiber meals first', async () => {
    const { lowestFiberFirst } = await import('./calc');
    expect(lowestFiberFirst([{ n: 'a', fiber: 3 }, { n: 'b' }, { n: 'c', fiber: 0.5 }]).map(x => x.n)).toEqual(['c', 'a', 'b']);
  });
});
