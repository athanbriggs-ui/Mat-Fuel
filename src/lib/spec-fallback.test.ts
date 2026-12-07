// SPEC.md is the fallback: with nothing else set (no custom numbers, no AI, no pantry, no schedule), the app is exactly
// the plan and math in SPEC.md. Everything added since only makes it easier to use. This test reads SPEC.md itself, so
// if the data or the math drifts from it, it fails.
import spec from '../../SPEC.md?raw';
import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { carbTiming, dayTarget, formatAmount, ingredientText, optionMacros, phaseTargets } from './calc';
import { computeTargets, emptyProfile } from './profile';
import { reference, scaleDay, scaleItems } from './scale';
import { BASE, RULES } from '../config';

const block = (title: string) => JSON.parse(spec.split(`### ${title}`)[1].split('```json')[1].split('```')[0]);
const foods = block('foods') as Record<string, { P: number; C: number; F: number; per: number; unit: string; name: string }>;
const options = block('options') as Record<string, { name: string; items: [string, number][] }>;
const days = block('days') as { id: string; slots: { id: string; target: object; mult: number; phase: string | null; options: string[] }[] }[];
const REF = reference(plan);
const specTargets = { P: BASE.P, C: BASE.C, F: BASE.F, split: BASE.carbSplit };

describe('SPEC.md is the fallback', () => {
  it('section 2 macros are shares of calories: protein, fat and carbs keep SPEC.md\'s percentages at any calorie level', () => {
    const row = spec.match(/\| Protein \/ Carbs \/ Fat \| (\d+) g \/ (\d+) g \/ (\d+) g \|/)!;
    const [P, C, F] = row.slice(1).map(Number), kcal = Number(spec.match(/\| Calories \| ([\d,]+) \|/)![1].replace(',', ''));
    expect(RULES.proteinShare).toBeCloseTo((P * 4) / kcal, 6);
    expect(RULES.fatShare).toBeCloseTo((F * 9) / kcal, 6);
    expect(1 - RULES.proteinShare - RULES.fatShare).toBeCloseTo((C * 4) / kcal, 2);
  });
  it('section 2 defaults: an empty profile at 128 lb aiming for 122–124 lb gets 1,700 kcal, 128 P / 207 C / 40 F, 76 oz, 70:30', () => {
    const t = computeTargets({ ...emptyProfile(), weight: 128, goalWeight: 123 }, new Date('2026-12-07T12:00:00'));
    expect([t.kcal, t.P, t.C, t.F, t.waterOz, t.split]).toEqual([1700, 128, 207, 40, 76, 70]);
  });
  it('Appendix A foods keep their macros, and every Appendix A option is unchanged', () => {
    for (const [id, f] of Object.entries(foods)) expect([plan.foods[id].P, plan.foods[id].C, plan.foods[id].F, plan.foods[id].per, plan.foods[id].unit], id).toEqual([f.P, f.C, f.F, f.per, f.unit]);
    for (const [id, o] of Object.entries(options)) expect(plan.options[id], id).toMatchObject({ name: o.name, items: o.items });
  });
  it('Appendix A days keep their slots, targets, counts and timing (T–1 options are the requested light-on-the-scale ones)', () => {
    for (const d of days) {
      const mine = plan.days.find(x => x.id === d.id)!;
      expect(mine.slots.map(s => [s.id, s.target, s.mult, s.phase]), d.id).toEqual(d.slots.map(s => [s.id, s.target, s.mult, s.phase]));
      if (d.id !== 't1') expect(mine.slots.map(s => s.options), d.id).toEqual(d.slots.map(s => s.options));
    }
  });
  it('section 5 and 8 math: b1 and mz1, day targets, 145 g before / 62 g after', () => {
    const r = (m: { P: number; C: number; F: number; kcal: number }) => [m.P, m.C, m.F, m.kcal].map(Math.round);
    expect(r(optionMacros(plan.options.b1, plan.foods))).toEqual([28, 42, 11, 379]);
    expect(r(optionMacros(plan.options.mz1, plan.foods))).toEqual([50, 68, 10, 559]);
    for (const id of ['practice', 'lift', 'break', 't3', 't2', 't1']) expect(r(dayTarget(plan.days.find(d => d.id === id)!.slots)), id).toEqual([128, 207, 40, 1700]);
    expect(r(dayTarget(plan.days.find(d => d.id === 'match')!.slots))).toEqual([110, 250, 29, 1701]);
    for (const id of ['practice', 'lift', 't3', 't2', 't1']) {
      const p = phaseTargets(plan.days.find(d => d.id === id)!.slots);
      expect([Math.round(p.before), Math.round(p.after)], id).toEqual([145, 62]);
    }
    expect(carbTiming([{ id: 'a', mult: 1, phase: 'before' }, { id: 'b', mult: 1, phase: 'after' }], { a: { P: 0, C: 70, F: 0 }, b: { P: 0, C: 30, F: 0 } }).ok).toBe(true);
    expect([0.25, 1.25, 0.5, 2].map(formatAmount)).toEqual(['¼', '1¼', '½', '2']);
  });
  it('at the spec numbers nothing is rescaled: every slot keeps its Appendix A target and portions', () => {
    for (const d of plan.days) for (const s of scaleDay(d, specTargets, REF)) {
      expect(s.portion, `${d.id}/${s.id}`).toBe(1);
      for (const k of ['P', 'C', 'F'] as const) expect(s.target[k], `${d.id}/${s.id} ${k}`).toBeCloseTo(s.base[k], 6);
      for (const id of s.options) expect(scaleItems(plan.options[id], plan.foods, s.portion)).toEqual(plan.options[id].items);
    }
  });
  it('ingredient text still names the same amounts (now by weight, per the later request)', () => {
    expect(ingredientText(plan.foods.egg, 2)).toBe('2 large eggs (100 g)');
  });
});
