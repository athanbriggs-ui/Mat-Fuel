import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { dayTarget, ingredientText, optionMacros, phaseTargets } from './calc';
import { measurable, reference, scaleDay, scaleItems } from './scale';

const REF = reference(plan);
const day = (id: string) => plan.days.find(d => d.id === id)!;

describe('fitting the plan to a teammate', () => {
  it('the spec numbers leave the plan exactly as written', () => {
    for (const d of plan.days) {
      const s = scaleDay(d, { P: 128, C: 207, F: 40, split: 70 }, REF);
      s.forEach((x, i) => { expect(x.target).toEqual(d.slots[i].target); expect(x.portion).toBe(1); });
    }
  });
  it('a bigger teammate gets their own day totals and keeps 70:30', () => {
    const t = { P: 165, C: 290, F: 58, split: 70 };
    const s = scaleDay(day('practice'), t, REF);
    const sum = dayTarget(s);
    expect(sum.P).toBeCloseTo(165); expect(sum.C).toBeCloseTo(290); expect(sum.F).toBeCloseTo(58);
    const ph = phaseTargets(s);
    expect(ph.before / (ph.before + ph.after)).toBeCloseTo(0.7, 2);
    expect(s[0].portion).toBeGreaterThan(1.2);
  });
  it('a custom carb split moves carbs between before and after', () => {
    const s = scaleDay(day('practice'), { P: 128, C: 207, F: 40, split: 60 }, REF);
    const ph = phaseTargets(s);
    expect(Math.round(ph.before)).toBe(124);
    expect(Math.round(ph.after)).toBe(83);
  });
  it('days without phases scale carbs evenly', () => {
    const s = scaleDay(day('match'), { P: 128 * 1.5, C: 207 * 1.5, F: 40 * 1.5, split: 70 }, REF);
    expect(dayTarget(s).C).toBeCloseTo(375);
  });
});

describe('portions', () => {
  it('factor 1 changes nothing', () => expect(scaleItems(plan.options.b1, plan.foods, 1)).toBe(plan.options.b1.items));
  it('rounds to amounts you can measure and lands near the scaled calories', () => {
    const items = scaleItems(plan.options.d1, plan.foods, 1.4);
    expect(items.map(([id, q]) => ingredientText(plan.foods[id], q))).toEqual(['160 g (5.6 oz) cooked chicken breast', '220 g (7.8 oz) cooked white rice', '125 g (4.4 oz) broccoli', '6 g (1⅓ tsp) olive oil']);
    const k0 = optionMacros(plan.options.d1, plan.foods).kcal, k1 = optionMacros({ items }, plan.foods).kcal;
    expect(k1 / k0).toBeGreaterThan(1.25); expect(k1 / k0).toBeLessThan(1.55);
  });
  it('keeps eggs, rice cakes and pouches whole', () => {
    expect(measurable('egg', plan.foods.egg, 2.6)).toBe(3);
    expect(measurable('egg', plan.foods.egg, 0.3)).toBe(1);
    expect(measurable('cor', plan.foods.cor, 0.345)).toBeCloseTo((60 / 44) * 0.25);   // 60 g of dry Cream of Rice
    expect(measurable('banana', plan.foods.banana, 0.7)).toBe(0.5);
  });
  it('never rounds an ingredient away', () => {
    const items = scaleItems(plan.options.t2b, plan.foods, 0.6);
    expect(items.every(([, q]) => q > 0)).toBe(true);
  });
});
