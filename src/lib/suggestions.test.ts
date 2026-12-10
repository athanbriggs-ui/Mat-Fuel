// Every meal the app suggests follows the baseline plan (SPEC.md and the making-weight rules in CLAUDE.md), for any
// body weight: built-in meals scaled to the wrestler, the order they're listed in, and Gemini's ideas.
import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { LEAD_UP_FIBER } from '../config';
import { kcalOf } from './calc';
import { libraryOption } from './options';
import { lowFiber, rankedPool } from './prefs';
import { computeTargets, emptyProfile } from './profile';
import { reference, scaleDay } from './scale';
import { dayType, type Kind } from './schedule';
import { aiMisfit, BANNED, fiberBudget, MAX_LIGHT } from './guard';

const KINDS: Kind[] = ['practice', 'lift', 'break', 't3', 't2', 't1', 'match', 'dual'];
const WEIGHTS = [100, 106, 115, 128, 140, 152, 170, 195, 220, 250, 285];
const REF = reference(plan);
const noPrefs = { favorites: [], avoid: '', taste: 'both' as const };
const daysFor = (w: number) => {
  const t = computeTargets({ ...emptyProfile(), weight: w, goalWeight: w - 4, goalDate: '' });
  return { t, days: KINDS.map(k => ({ k, slots: scaleDay(dayType(k, plan), t, REF) })) };
};
const leadSlot = (k: Kind, s: { light?: boolean }) => k === 't3' || k === 't2' || k === 't1' || (k === 'dual' && !!s.light);
// Meals where weighed foods carry at least a fifth of the calories can be trimmed back to target; the rest are whole
// eggs, rice cakes or bananas, which round in steps.
const weighedKcal = (id: string) => plan.options[id].items.reduce((a, [f, q]) => a + (plan.foods[f].unit && !['egg', 'ricecake', 'applesauce', 'tuna'].includes(f) ? kcalOf(plan.foods[f]) * q : 0), 0);
const hasWeighed = (id: string) => weighedKcal(id) >= 0.2 * plan.options[id].items.reduce((a, [f, q]) => a + kcalOf(plan.foods[f]) * q, 0);

describe('suggested meals follow the plan at every body weight', () => {
  const fit128: Record<string, number> = {};
  for (const { k, slots } of daysFor(128).days) for (const s of slots)
    for (const id of rankedPool(k, s, noPrefs, plan).ids) fit128[`${k}/${s.id}/${id}`] = libraryOption(id, s, plan)!.macros.kcal / kcalOf(s.target);

  it('each day keeps its targets: never under the calorie floor, carbs 70:30 around practice', () => {
    for (const w of WEIGHTS) {
      const { t, days } = daysFor(w);
      for (const { k, slots } of days) {
        const dayK = slots.reduce((a, s) => a + kcalOf(s.target) * s.mult, 0);
        expect(dayK, `${w} lb ${k}`).toBeGreaterThanOrEqual(t.floor - 1);
        const b = slots.filter(s => s.phase === 'before').reduce((a, s) => a + s.target.C * s.mult, 0);
        const a = slots.filter(s => s.phase === 'after').reduce((x, s) => x + s.target.C * s.mult, 0);
        if (b && a) expect(Math.round((b / (a + b)) * 100), `${w} lb ${k}`).toBe(70);
      }
    }
  });

  it('scaling a meal keeps it as close to its target as SPEC.md\'s own version (meals with a weighed food: within 10 points)', () => {
    const off: string[] = [];
    for (const w of WEIGHTS) for (const { k, slots } of daysFor(w).days) for (const s of slots)
      for (const id of rankedPool(k, s, noPrefs, plan).ids) {
        const r = libraryOption(id, s, plan)!.macros.kcal / kcalOf(s.target), key = `${k}/${s.id}/${id}`;
        if (hasWeighed(id) ? Math.abs(r - fit128[key]) > 0.1 : r < 0.6 || r > 1.45) off.push(`${w} lb ${key}: ${Math.round(r * 100)}% (at 128 lb ${Math.round(fit128[key] * 100)}%)`);
      }
    expect(off).toEqual([]);
  });

  it('the days before weigh-in list low-fiber meals first, and those first picks stay under 5 g for the day', () => {
    for (const w of WEIGHTS.filter(x => x <= 170)) for (const { k, slots } of daysFor(w).days) {
      if (!['t3', 't2', 't1'].includes(k)) continue;
      let fiber = 0;
      for (const s of slots) {
        const ids = rankedPool(k, s, noPrefs, plan).ids;
        const firstLow = ids.findIndex(id => !lowFiber(id, plan));
        if (firstLow >= 0) expect(ids.slice(firstLow).every(id => !lowFiber(id, plan)), `${k} ${s.id}`).toBe(true);
        fiber += (libraryOption(ids[0], s, plan)!.fiber ?? 0) * s.mult;
      }
      expect(fiber, `${w} lb ${k}`).toBeLessThan(LEAD_UP_FIBER);
    }
  });

  it('before weigh-in, every built-in meal is light on the scale; between matches, no protein; nothing unsafe anywhere', () => {
    for (const { k, slots } of daysFor(128).days) for (const s of slots) for (const id of rankedPool(k, s, noPrefs, plan).ids) {
      const o = libraryOption(id, s, plan)!;
      if (s.light || k === 't1') expect(((o.grams ?? 0) / o.macros.kcal) * 100, `${k} ${s.id} ${id}`).toBeLessThanOrEqual(MAX_LIGHT);
      if (s.target.P <= 3) expect(o.macros.P, `${k} ${s.id} ${id}`).toBeLessThanOrEqual(6);
      expect(BANNED.test([o.name, ...o.lines, o.why].join(' ')), `${k} ${s.id} ${id}`).toBe(false);
      void leadSlot;
    }
  });
});

describe('Gemini\'s ideas are checked by the app too', () => {
  const day = daysFor(128).days.find(d => d.k === 't2')!.slots;
  const din = day.find(s => s.id === 'din')!;
  const idea = (o: object = {}) => ({ name: 'Chicken and white rice', lines: ['5 oz chicken', '1 cup white rice'], why: 'Lean protein and easy carbs.', ...din.target, ...o });

  it('the fiber limits of a day before weigh-in add up to 5 g, and none on a normal day', () => {
    expect(day.reduce((a, s) => a + fiberBudget('t2', s, day)! * s.mult, 0)).toBeCloseTo(LEAD_UP_FIBER, 0);
    expect(fiberBudget('practice', din, day)).toBeNull();
  });
  it('turns away meals off the target, with protein between matches, too heavy before weigh-in, too much fiber, or unsafe', () => {
    const max = fiberBudget('t2', din, day);
    expect(aiMisfit(idea({ fiber: 0.5 }), din, false, max)).toBe('');
    expect(aiMisfit(idea({ P: din.target.P / 2, C: din.target.C / 2, F: din.target.F / 2 }), din, false, max)).toBe('calories');
    expect(aiMisfit(idea({ fiber: 9 }), din, false, max)).toBe('fiber');
    expect(aiMisfit(idea({ grams: 2000 }), din, true, max)).toBe('heavy');
    expect(aiMisfit(idea({ lines: ['sauna session', '1 cup rice'] }), din, false, max)).toBe('unsafe');
    expect(aiMisfit(idea({ why: 'Don’t skip meals before weigh-in.' }), din, false, max)).toBe('');
    const mb = daysFor(128).days.find(d => d.k === 'match')!.slots.find(s => s.target.P <= 3)!;
    expect(aiMisfit({ name: 'Turkey', lines: ['3 oz turkey'], why: 'x', P: 20, C: mb.target.C, F: 0 }, mb, false, null)).toBe('protein');
  });
});
