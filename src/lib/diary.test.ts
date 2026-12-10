// The food diary: editing, moving, repeating, starring and splitting an eaten meal keep the day's totals right.
import { describe, expect, it } from 'vitest';
import { reducer, type AppState } from '../state';
import { emptyProfile } from './profile';
import { emptySched } from './mysched';
import { again, mealFoods, rescale } from './logfood';
import { libraryOption } from './options';
import { plan } from '../data/plan';
import { computeTargets } from './profile';
import { eaten, planDay } from './dayplan';
import type { LoggedFood } from '../types';

const base = (): AppState => ({ v: 1, profile: emptyProfile(), days: {}, ai: {}, mine: {}, weights: {}, flex: {}, device: 'a'.repeat(24), pantry: [], season: {}, theme: 'auto', prefSig: '', sched: emptySched(), recent: [], favorites: [], seen: {}, done: [], streakOn: true, munch: null, team: null, greetedOn: '' });
const bagel: LoggedFood = { id: 'f1', name: 'Plain bagel', amount: '1 bagel', src: 'food', P: 10, C: 50, F: 1.5, kcal: 254, fiber: 2, Na: 400 };
const D = '2026-12-10';

describe('diary', () => {
  it('editing the amount scales the numbers from what was first logged', () => {
    const two = rescale(bagel, 2)!;
    expect(two).toMatchObject({ id: 'f1', amount: '2 × 1 bagel', P: 20, C: 100, F: 3, kcal: 508, fiber: 4, Na: 800, x: 2 });
    const half = rescale(two, 0.5)!;   // from the original, not from the doubled amount
    expect(half).toMatchObject({ amount: '½ × 1 bagel', P: 5, C: 25, kcal: 127 });
    expect(rescale(half, 1)).toMatchObject({ amount: '1 bagel', P: 10, C: 50 });
    expect(rescale(bagel, 0)).toBeNull();
  });
  it('edit, move and remove change only that entry', () => {
    let s = reducer(base(), { type: 'logFood', day: D, slot: 'b', food: bagel });
    s = reducer(s, { type: 'editFood', day: D, slot: 'b', food: rescale(bagel, 2)! });
    expect(s.days[D].foods.b[0].P).toBe(20);
    s = reducer(s, { type: 'moveFood', day: D, from: 'b', to: 'l', id: 'f1' });
    expect(s.days[D].foods.b).toEqual([]);
    expect(s.days[D].foods.l[0].P).toBe(20);
    s = reducer(s, { type: 'unlogFood', day: D, slot: 'l', id: 'f1' });
    expect(s.days[D].foods.l).toEqual([]);
  });
  it('log again makes a new entry with the same numbers', () => {
    const a = again(rescale(bagel, 2)!);
    expect(a.id).not.toBe('f1');
    expect(a).toMatchObject({ name: 'Plain bagel', amount: '2 × 1 bagel', P: 20 });
    expect(a.base).toBeUndefined();
  });
  it('starring toggles a favorite', () => {
    let s = reducer(base(), { type: 'fav', food: bagel });
    expect(s.favorites.map(f => f.name)).toEqual(['Plain bagel']);
    s = reducer(s, { type: 'fav', food: { ...bagel, id: 'other' } });
    expect(s.favorites).toEqual([]);
  });
  it('splitting an eaten planned meal into its foods keeps the day’s totals', () => {
    const t = computeTargets(emptyProfile());
    const dp = planDay(D, emptyProfile(), {}, t);
    const slot = dp.slots.find(x => x.mult > 1) ?? dp.slots[0];
    const key = `lib:${slot.options[0]}`;
    let s = reducer(base(), { type: 'ate', day: D, slot: slot.id, key, on: true });
    const before = eaten(dp, s.days[D], {}, plan).totals;
    const o = libraryOption(slot.options[0], slot, plan)!;
    const foods = mealFoods(o, slot.mult);
    expect(foods.length).toBe(o.detail!.length);
    s = reducer(s, { type: 'splitMeal', day: D, slot: slot.id, foods });
    expect(s.days[D].ate[slot.id]).toBeUndefined();
    expect(s.days[D].sel[slot.id]).toBeUndefined();
    const after = eaten(dp, s.days[D], {}, plan).totals;
    for (const k of ['P', 'C', 'F'] as const) expect(after[k]).toBeCloseTo(before[k], 0);
    expect(Math.abs(after.kcal - before.kcal)).toBeLessThanOrEqual(foods.length);
  });
  it('a meal without ingredient numbers becomes one food', () => {
    const f = mealFoods({ name: 'Team pasta', macros: { P: 30, C: 90, F: 12 } }, 1);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ name: 'Team pasta', amount: '1 meal', P: 30, C: 90, F: 12, kcal: 588 });
  });
  it('splitting a meal that wasn’t eaten does nothing', () => {
    const s = base();
    expect(reducer(s, { type: 'splitMeal', day: D, slot: 'b', foods: [bagel] })).toBe(s);
  });
});
