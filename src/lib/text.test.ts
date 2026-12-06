import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { personalize } from './text';

const base = { kcal: 1700, before: 145, after: 62, split: 70, waterOz: 76, P: 128, matchP: 110 };

describe('why text', () => {
  it('leaves the spec text alone for the spec numbers', () => {
    for (const d of plan.days) {
      expect(personalize(d.why, base)).toBe(d.why);
      expect(personalize(d.water.why, base)).toBe(d.water.why);
    }
  });
  it('swaps in a teammate’s numbers', () => {
    const s = personalize(plan.days[0].why, { ...base, kcal: 2300, before: 210, after: 90 });
    expect(s).toContain('2,300 calories'); expect(s).toContain('~210 g'); expect(s).toContain('~90 g');
    expect(personalize(plan.days[3].water.why, { ...base, waterOz: 92 })).toContain('Why 92 oz');
    expect(personalize(plan.days[6].why, { ...base, P: 160, matchP: 137 })).toContain('around 137 g instead of 160 g');
  });
  it('keeps the no-dehydration wording', () => {
    const s = personalize(plan.days.find(d => d.id === 't3')!.water.why, { ...base, waterOz: 100 });
    expect(s).toMatch(/not to dehydrate/);
    expect(personalize(plan.days.find(d => d.id === 't3')!.why, base)).toMatch(/about 2–3 lb \(my estimate\)/);
  });
});
