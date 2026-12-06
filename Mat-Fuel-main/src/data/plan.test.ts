// Data checks from SPEC.md section 8.
import { describe, expect, it } from 'vitest';
import { plan } from './plan';
import { dayTarget, dayTotals, optionMacros, phaseTargets } from '../lib/calc';

const day = (id: string) => plan.days.find(d => d.id === id)!;

describe('plan data', () => {
  it('has the seven day types in tab order', () => {
    expect(plan.days.map(d => d.tab)).toEqual(['Practice', 'Practice + lift', 'Break day', 'T–3', 'T–2', 'T–1', 'Match day']);
  });
  it('every referenced option and food exists', () => {
    for (const d of plan.days) for (const s of d.slots) for (const o of s.options) expect(plan.options[o], `${d.id}/${s.id}/${o}`).toBeDefined();
    for (const [id, o] of Object.entries(plan.options)) for (const [f] of o.items) expect(plan.foods[f], `${id}/${f}`).toBeDefined();
  });
  it('each slot has 3–4 options', () => {
    for (const d of plan.days) for (const s of d.slots) expect(s.options.length, `${d.id}/${s.id}`).toBeGreaterThanOrEqual(3);
    for (const d of plan.days) for (const s of d.slots) expect(s.options.length, `${d.id}/${s.id}`).toBeLessThanOrEqual(4);
  });
  it('slot counts per day', () => {
    for (const id of ['practice', 'lift', 't3', 't2', 't1']) expect(day(id).slots).toHaveLength(6);
    expect(day('break').slots).toHaveLength(5);
    expect(day('match').slots).toHaveLength(5);
  });
  it('day targets: 128 P / 207 C / 40 F = 1,700 kcal', () => {
    for (const id of ['practice', 'lift', 'break', 't3', 't2', 't1']) {
      const t = dayTarget(day(id).slots);
      expect([t.P, t.C, t.F, t.kcal], id).toEqual([128, 207, 40, 1700]);
    }
  });
  it('match day: 110 P / 250 C / 29 F = 1,701 kcal', () => {
    const t = dayTarget(day('match').slots);
    expect([t.P, t.C, t.F, t.kcal]).toEqual([110, 250, 29, 1701]);
  });
  it("70:30 days: 'before' carbs 145 g, 'after' 62 g", () => {
    for (const id of ['practice', 'lift', 't3', 't2', 't1']) expect(phaseTargets(day(id).slots), id).toEqual({ before: 145, after: 62 });
  });
  it('lint: picking the Nth option everywhere lands near 1,500–1,850 kcal (warns only)', () => {
    for (const d of plan.days) {
      const most = Math.max(...d.slots.map(s => s.options.length));
      for (let n = 0; n < most; n++) {
        const picked = Object.fromEntries(d.slots.map(s => [s.id, optionMacros(plan.options[s.options[Math.min(n, s.options.length - 1)]], plan.foods)]));
        const k = dayTotals(d.slots, picked).kcal;
        if (k < 1500 || k > 1850) console.warn(`lint: ${d.id} option #${n + 1} everywhere = ${Math.round(k)} kcal`);
      }
    }
    expect(true).toBe(true);
  });
});
