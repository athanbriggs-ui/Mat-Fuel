import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { favoriteHits, isAvoided, optionTaste, rankedPool, terms, textAvoided } from './prefs';

const slot = (d: string, s: string) => plan.days.find(x => x.id === d)!.slots.find(x => x.id === s)!;
const prof = (o: object) => ({ favorites: [] as string[], avoid: '', taste: 'both' as const, ...o });

describe('preferences', () => {
  it('splits avoid text', () => expect(terms('peanuts, shellfish and mushrooms')).toEqual(['peanuts', 'shellfish', 'mushrooms']));
  it('sweet or savory', () => {
    expect(optionTaste(plan.options.b3, plan.foods)).toBe('sweet');
    expect(optionTaste(plan.options.b1, plan.foods)).toBe('savory');
    expect(optionTaste(plan.options.d1, plan.foods)).toBe('savory');
  });
  it('favorites match by meaning, not just spelling', () => {
    expect(favoriteHits(plan.options.d2, ['Steak'], plan.foods)).toBe(1);
    expect(favoriteHits(plan.options.b2, ['Oatmeal'], plan.foods)).toBe(1);
    expect(favoriteHits(plan.options.b1, ['Pizza'], plan.foods)).toBe(0);
  });
  it('peanut allergy hides peanut butter options', () => {
    expect(isAvoided(plan.options.b3, 'peanuts', plan.foods)).toBe(true);
    expect(isAvoided(plan.options.b1, 'peanuts', plan.foods)).toBe(false);
    const pool = rankedPool('practice', slot('practice', 'eve'), prof({ avoid: 'peanut' }), plan);
    expect(pool.ids.every(id => !plan.options[id].items.some(([f]) => f === 'pb'))).toBe(true);
    expect(pool.hidden).toBeGreaterThan(0);
  });
  it('dairy-free hides yogurt, milk and whey', () => {
    expect(isAvoided(plan.options.t1, 'dairy', plan.foods)).toBe(true);
    expect(isAvoided(plan.options.t2, 'dairy', plan.foods)).toBe(false);
  });
  it('favorites come first', () => {
    const pool = rankedPool('practice', slot('practice', 'din'), prof({ favorites: ['Salmon'] }), plan);
    expect(plan.options[pool.ids[0]].items.some(([f]) => f === 'salmon')).toBe(true);
  });
  it('taste nudges the order', () => {
    const pool = rankedPool('practice', slot('practice', 'brk'), prof({ taste: 'sweet' }), plan);
    expect(optionTaste(plan.options[pool.ids[0]], plan.foods)).toBe('sweet');
  });
  it('weigh-in days only use their own low-fiber list', () => {
    const pool = rankedPool('t3', slot('t3', 'brk'), prof({}), plan);
    expect(pool.ids.sort()).toEqual(['lb1', 'lb2', 'lb3']);
  });
  it('training days borrow low-fiber options for variety', () => {
    expect(rankedPool('practice', slot('practice', 'brk'), prof({}), plan).ids.length).toBe(7);
  });
  it('text check for AI options', () => {
    expect(textAvoided('2 tbsp peanut butter on toast', 'peanuts')).toBe(true);
    expect(textAvoided('Greek yogurt bowl', 'dairy')).toBe(true);
    expect(textAvoided('chicken and rice', 'dairy, shellfish')).toBe(false);
    expect(textAvoided('shrimp tacos', 'shellfish')).toBe(true);
  });
});
