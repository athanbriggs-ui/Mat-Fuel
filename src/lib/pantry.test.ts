import { emptySched } from './mysched';
import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { foodsIn, fromPantry, guessCategory, makeable, mergeItems, pantryForAi, pantryUse, splitTyped, validBarcode } from './pantry';
import { cleanCode, upcEtoA } from './barcode';
import { prefSignature, rankedPool } from './prefs';
import { reducer, type AppState } from '../state';
import { emptyProfile } from './profile';
import type { PantryItem } from '../types';

const item = (name: string, o: Partial<PantryItem> = {}): PantryItem => ({ id: `p-${name}`, name, category: 'other', source: 'typed', added: '2026-12-05', ...o });
const slot = (d: string, s: string) => plan.days.find(x => x.id === d)!.slots.find(x => x.id === s)!;
const prof = { favorites: [] as string[], avoid: '', taste: 'both' as const };

describe('pantry words → the plan’s foods', () => {
  it('reads store names', () => {
    expect(foodsIn('Great Value Long Grain White Rice')).toEqual(['rice']);
    expect(foodsIn('Kirkland boneless skinless chicken breast')).toEqual(['chicken']);
    expect(foodsIn('Old Fashioned Oats')).toEqual(['oats']);
    expect(foodsIn('Chobani Greek Yogurt, plain nonfat')).toEqual(['gyog']);
    expect(foodsIn('Jif Creamy Peanut Butter')).toEqual(['pb']);
  });
  it('keeps look-alikes apart', () => {
    expect(foodsIn('egg whites')).toEqual(['ewhite']);
    expect(foodsIn('a dozen eggs')).toEqual(['egg']);
    expect(foodsIn('chicken broth')).toEqual([]);
    expect(foodsIn('rice cakes')).toEqual(['ricecake']);
    expect(foodsIn('cream of rice')).toEqual(['cor']);
    expect(foodsIn('chocolate milk')).toEqual(['choc']);
    expect(foodsIn('almond milk')).toEqual([]);
    expect(foodsIn('peanut butter cups')).toEqual([]);
    expect(foodsIn('beef jerky')).toEqual([]);
    expect(foodsIn('potato chips')).toEqual([]);
    expect(foodsIn('spaghetti sauce')).toEqual(['marinara']);
  });
  it('guesses a shelf', () => {
    expect(guessCategory('Tyson chicken thighs')).toBe('protein');
    expect(guessCategory('shredded cheddar cheese')).toBe('dairy');
    expect(guessCategory('Doritos chips')).toBe('snacks');
    expect(guessCategory('orange juice')).toBe('drinks');
    expect(guessCategory('baking soda')).toBe('other');
    expect(guessCategory('Honey Nut Cheerios')).toBe('grains');
    expect(guessCategory('mixed nuts')).toBe('protein');
    expect(guessCategory('Kraft Mac & Cheese')).toBe('grains');
  });
});

describe('adding to the pantry', () => {
  it('splits a typed list (list numbers go, amounts stay)', () => {
    expect(splitTyped('chicken breast, eggs\n2 boxes pasta\n- bananas;  rice ')).toEqual(['chicken breast', 'eggs', '2 boxes pasta', 'bananas', 'rice']);
    expect(splitTyped('1. rice\n2) milk\n• oats')).toEqual(['rice', 'milk', 'oats']);
  });
  it('skips the same food twice (same barcode or name)', () => {
    let p = mergeItems([], [item('Eggs'), item('Rice', { upc: '012345678905' })]);
    p = mergeItems(p, [item('eggs', { id: 'new', amount: '18' }), item('Jasmine rice', { upc: '012345678905' })]);
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ id: 'p-Eggs', amount: '18' });
    expect(p[1]).toMatchObject({ id: 'p-Rice', name: 'Jasmine rice' });
  });
  it('sends the team server only names and label numbers', () => {
    const out = pantryForAi([item('Rice', { upc: '012345678905', brand: 'Store', serving: '45 g', label: { kcal: 160, P: 3, C: 36, F: 0 } })]);
    expect(out).toEqual([{ name: 'Rice', serving: '45 g', P: 3, C: 36, F: 0 }]);
  });
});

describe('barcodes', () => {
  it('checks the check digit', () => {
    expect(validBarcode('036000291452')).toBe(true);     // UPC-A
    expect(validBarcode('036000291453')).toBe(false);
    expect(validBarcode('4006381333931')).toBe(true);    // EAN-13
    expect(validBarcode('96385074')).toBe(true);         // EAN-8
    expect(validBarcode('12345')).toBe(false);
  });
  it('expands short UPC-E codes', () => {
    expect(upcEtoA('04252614')).toBe('042100005264');
    expect(cleanCode('04252614', 'upc_e')).toBe('042100005264');
    expect(cleanCode(' 0 36000 29145 2 ')).toBe('036000291452');
    expect(cleanCode('036000291453')).toBeNull();
  });
});

describe('meal ideas from the pantry', () => {
  const pantry = ['chicken breast', 'white rice', 'broccoli', 'eggs', 'bread', 'bananas'].map(n => item(n));
  it('knows which built-in meals it makes (oil assumed)', () => {
    const use = pantryUse(pantry, true);
    expect(fromPantry(plan.options.d1, use)).toBe(true);        // chicken, rice, broccoli, oil
    expect(fromPantry(plan.options.d2, use)).toBe(false);       // needs beef
    expect(makeable(plan, use)).toEqual(expect.arrayContaining(['d1', 't2', 'p3', 'mx3']));
  });
  it('an out-of-stock item doesn’t count for matching or go to Gemini', () => {
    const out = pantry.map(it => (it.name === 'broccoli' ? { ...it, out: true } : it));
    const use = pantryUse(out, true);
    expect(fromPantry(plan.options.d1, use)).toBe(false);       // broccoli is out
    expect(use.count).toBe(pantry.length - 1);
    expect(pantryForAi(out).map(x => x.name)).not.toContain('broccoli');
    expect(pantryUse(pantry.map(it => ({ ...it, out: true })), true).only).toBe(false);   // all out: nothing to limit to
  });
  it('pantry only: just the meals it makes', () => {
    const pool = rankedPool('break', slot('break', 'din'), { ...prof, pantryUse: pantryUse(pantry, true) }, plan);
    expect(pool.ids).toContain('d1');
    expect(pool.ids.every(id => fromPantry(plan.options[id], pantryUse(pantry, true)))).toBe(true);
    expect(pool.hidden).toBeGreaterThan(0);
  });
  it('pantry kept but not "only": its meals come first, nothing hidden', () => {
    const use = pantryUse(pantry, false);
    const pool = rankedPool('break', slot('break', 'din'), { ...prof, pantryUse: use }, plan);
    const plain = rankedPool('break', slot('break', 'din'), prof, plan);
    expect(pool.ids[0]).toBe('d1');
    expect(pool.ids.length).toBe(plain.ids.length);
  });
  it('pantry only and nothing fits: no built-in meals (the app says so and offers any foods)', () => {
    const pool = rankedPool('practice', slot('practice', 'din'), { ...prof, pantryUse: pantryUse([item('bananas')], true) }, plan);
    expect(pool.ids).toEqual([]);
  });
  it('"only" with an empty pantry changes nothing', () => {
    const pool = rankedPool('practice', slot('practice', 'din'), { ...prof, pantryUse: pantryUse([], true) }, plan);
    expect(pool).toEqual(rankedPool('practice', slot('practice', 'din'), prof, plan));
  });
  it('turning "only" on is a new food answer', () => {
    const p = emptyProfile();
    expect(prefSignature(p)).not.toBe(prefSignature({ ...p, pantry: { only: true } }));
  });
});

describe('pantry in the app state', () => {
  const base = (only: boolean): AppState => ({
    v: 1, profile: { ...emptyProfile(), pantry: { only } }, days: { '2026-12-05': { shown: { din: ['lib:d2'] }, sel: { din: 'lib:d2' }, off: {}, water: 0, eaten: {}, aiSeeded: true } as never },
    ai: {}, mine: {}, weights: {}, flex: {}, device: 'a'.repeat(24), pantry: [], season: {}, theme: 'auto', prefSig: '',
    sched: emptySched(), recent: [], favorites: [], seen: {}, done: [], streakOn: true, munch: null, team: null, greetedOn: '',
  });
  it('with "only" on, a pantry change shows fresh options (picks stay)', () => {
    const s = reducer(base(true), { type: 'pantryAdd', items: [item('rice')] });
    expect(s.pantry).toHaveLength(1);
    expect(s.days['2026-12-05'].shown).toEqual({});
    expect(s.days['2026-12-05'].sel.din).toBe('lib:d2');
  });
  it('with "only" off, the shown options stay put', () => {
    let s = reducer(base(false), { type: 'pantryAdd', items: [item('rice'), item('eggs')] });
    expect(s.days['2026-12-05'].shown.din).toEqual(['lib:d2']);
    s = reducer(s, { type: 'pantryRemove', id: 'p-rice' });
    expect(s.pantry.map(x => x.name)).toEqual(['eggs']);
    s = reducer(s, { type: 'pantryClear' });
    expect(s.pantry).toEqual([]);
  });
});
