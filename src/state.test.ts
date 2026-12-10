import { emptySched } from './lib/mysched';
import { describe, expect, it } from 'vitest';
import { prune, readDay, reducer, type AppState } from './state';
import { emptyProfile } from './lib/profile';
import type { AiOption } from './types';

const base = (): AppState => ({ v: 1, profile: emptyProfile(), days: {}, ai: {}, mine: {}, weights: {}, flex: {}, device: 'a'.repeat(24), pantry: [], season: {}, theme: 'auto', prefSig: '', sched: emptySched(), recent: [], favorites: [], seen: {}, done: [], streakOn: true, munch: null, team: null, greetedOn: '' });
const meal: AiOption = { key: 'my:a1', name: 'Burrito bowl', lines: ['6 oz chicken', '1 cup rice'], P: 56, C: 45, F: 6, why: 'Your own meal.' };

describe('own meals', () => {
  it('saving one keeps it, shows it first on that meal and picks it', () => {
    const s = reducer(base(), { type: 'mine', meal, day: '2026-12-05', slot: 'din', keys: ['lib:d1', 'lib:d2', 'lib:d3'] });
    expect(s.mine['my:a1']).toEqual(meal);
    expect(s.days['2026-12-05'].shown.din).toEqual(['my:a1', 'lib:d1', 'lib:d2', 'lib:d3']);
    expect(s.days['2026-12-05'].sel.din).toBe('my:a1');
  });
  it('editing one replaces it without duplicating the card', () => {
    let s = reducer(base(), { type: 'mine', meal, day: '2026-12-05', slot: 'din', keys: ['lib:d1'] });
    s = reducer(s, { type: 'mine', meal: { ...meal, name: 'Big bowl' }, day: '2026-12-05', slot: 'din', keys: s.days['2026-12-05'].shown.din });
    expect(s.days['2026-12-05'].shown.din).toEqual(['my:a1', 'lib:d1']);
    expect(s.mine['my:a1'].name).toBe('Big bowl');
  });
  it('deleting one takes it off every day and un-picks it', () => {
    let s = reducer(base(), { type: 'mine', meal, day: '2026-12-05', slot: 'din', keys: ['lib:d1'] });
    s = reducer(s, { type: 'mine', meal, day: '2026-12-06', slot: 'lun', keys: [] });
    s = reducer(s, { type: 'unmine', key: 'my:a1' });
    expect(s.mine).toEqual({});
    expect(s.days['2026-12-05'].sel.din).toBeUndefined();
    expect(s.days['2026-12-05'].shown.din).toEqual(['lib:d1']);
    expect(s.days['2026-12-06'].shown.lun).toEqual([]);
  });
  it('own meals are never pruned, unused AI ideas are', () => {
    let s = reducer(base(), { type: 'mine', meal });
    s = { ...s, ai: { 'ai:x': { ...meal, key: 'ai:x' } } };
    const p = prune(s, new Date(2026, 11, 5));
    expect(p.mine['my:a1']).toBeTruthy();
    expect(p.ai).toEqual({});
  });
  it('days more than two weeks back are dropped', () => {
    let s = reducer(base(), { type: 'water', day: '2026-11-01', delta: 8 });
    s = reducer(s, { type: 'water', day: '2026-11-30', delta: 8 });
    expect(Object.keys(prune(s, new Date(2026, 11, 5)).days)).toEqual(['2026-11-30']);
  });
});

describe('AI first fill', () => {
  it('is marked per day, and cleared when food answers change', () => {
    let s = reducer(base(), { type: 'seeded', day: '2026-12-05' });
    expect(s.days['2026-12-05'].aiSeeded).toBe(true);
    s = reducer(s, { type: 'profile', profile: { ...s.profile!, favorites: ['Tacos'] } });
    expect(s.days['2026-12-05'].aiSeeded).toBe(false);
  });
});

describe('weigh-ins and the flex day', () => {
  it('logs a weight to one decimal, and removes it', () => {
    let s = reducer(base(), { type: 'weight', day: '2026-12-05', lb: 128.44 });
    expect(s.weights['2026-12-05']).toBe(128.4);
    s = reducer(s, { type: 'weight', day: '2026-12-05', lb: null });
    expect(s.weights).toEqual({});
  });
  it('moves the flex day for one week', () => {
    const s = reducer(base(), { type: 'flex', week: '2026-12-06', day: '2026-12-11' });
    expect(s.flex).toEqual({ '2026-12-06': '2026-12-11' });
  });
});

describe('planned and eaten', () => {
  const d = '2026-12-05';
  it('planning a meal doesn’t mark it eaten; "Ate this" does, and tapping again undoes it', () => {
    let s = reducer(base(), { type: 'plan', day: d, slot: 'brk', key: 'lib:b1' });
    expect(s.days[d].sel.brk).toBe('lib:b1');
    expect(s.days[d].ate.brk).toBeUndefined();
    s = reducer(s, { type: 'ate', day: d, slot: 'brk' });
    expect(s.days[d].ate.brk).toBe(true);
    s = reducer(s, { type: 'ate', day: d, slot: 'brk' });
    expect(s.days[d].ate.brk).toBeUndefined();
    expect(s.days[d].sel.brk).toBe('lib:b1');
  });
  it('eating a different option swaps it in; planning again resets eaten', () => {
    let s = reducer(base(), { type: 'plan', day: d, slot: 'brk', key: 'lib:b1' });
    s = reducer(s, { type: 'ate', day: d, slot: 'brk', key: 'lib:b2' });
    expect(s.days[d]).toMatchObject({ sel: { brk: 'lib:b2' }, ate: { brk: true } });
    s = reducer(s, { type: 'plan', day: d, slot: 'brk', key: 'lib:b3' });
    expect(s.days[d]).toMatchObject({ sel: { brk: 'lib:b3' }, ate: {} });
    s = reducer(s, { type: 'plan', day: d, slot: 'brk', key: 'lib:b3' });
    expect(s.days[d].sel.brk).toBeUndefined();
  });
  it('"Ate this" with nothing planned does nothing', () => {
    const s = reducer(base(), { type: 'ate', day: d, slot: 'brk' });
    expect(s.days[d]).toBeUndefined();
  });
  it('logged foods add up per meal and remember recent foods', () => {
    const food = { id: 'f1', name: 'Banana', amount: '1 medium', P: 1, C: 27, F: 0, kcal: 105, src: 'food' as const };
    let s = reducer(base(), { type: 'logFood', day: d, slot: 'pre', food });
    s = reducer(s, { type: 'logFood', day: d, slot: 'pre', food: { ...food, id: 'f2' } });
    expect(s.days[d].foods.pre).toHaveLength(2);
    expect(s.recent).toHaveLength(1);
    s = reducer(s, { type: 'unlogFood', day: d, slot: 'pre', id: 'f1' });
    expect(s.days[d].foods.pre.map(f => f.id)).toEqual(['f2']);
    s = reducer(s, { type: 'resetDay', day: d });
    expect(s.days[d].foods).toEqual({});
  });
  it('older saves: picks on past days count as eaten, future picks stay planned', () => {
    const past = readDay({ sel: { brk: 'lib:b1' }, water: 8, shown: {}, off: {} } as never, '2026-12-01', '2026-12-05');
    const future = readDay({ sel: { brk: 'lib:b1' }, water: 0, shown: {}, off: {} } as never, '2026-12-08', '2026-12-05');
    expect(past.ate).toEqual({ brk: true });
    expect(future.ate).toEqual({});
    expect(past.foods).toEqual({});
  });
  it('streak days are kept once', () => {
    let s = reducer(base(), { type: 'done', day: d, on: true });
    s = reducer(s, { type: 'done', day: d, on: true });
    expect(s.done).toEqual([d]);
    s = reducer(s, { type: 'done', day: d, on: false });
    expect(s.done).toEqual([]);
  });
});

describe('Munchmark link', () => {
  const d = '2026-12-07';
  const food = (id: string, kcal = 100) => ({ id, name: id, amount: '', src: 'munchmark' as const, P: 1, C: 1, F: 1, kcal });
  it('replaces what came from Munchmark, keeps what was logged here, and swaps its water', () => {
    let s = reducer(base(), { type: 'munchLink', code: 'ABCDEFGHJKMNPQRSTUVW' });
    s = reducer(s, { type: 'water', day: d, delta: 16 });
    s = reducer(s, { type: 'logFood', day: d, slot: 'brk', food: { id: 'f1', name: 'Toast', amount: '', src: 'quick', P: 1, C: 1, F: 1, kcal: 80 } });
    s = reducer(s, { type: 'munchSync', at: 't1', days: { [d]: { foods: { brk: [food('mm:a')], din: [food('mm:b')] }, water: 20 } } });
    expect(s.days[d].foods.brk.map(f => f.id)).toEqual(['f1', 'mm:a']);
    expect(s.days[d].water).toBe(36);
    s = reducer(s, { type: 'munchSync', at: 't2', days: { [d]: { foods: { din: [food('mm:b', 200)] }, water: 30 } } });
    expect(s.days[d].foods.brk.map(f => f.id)).toEqual(['f1']);
    expect(s.days[d].foods.din[0].kcal).toBe(200);
    expect(s.days[d].water).toBe(46);
    expect(s.munch?.at).toBe('t2');
    s = reducer(s, { type: 'unlogFood', day: d, slot: 'din', id: 'mm:b' });
    expect(s.munch?.skip).toEqual(['mm:b']);
  });
  it('does nothing when the link is off', () => {
    const s = base();
    expect(reducer(s, { type: 'munchSync', at: 't', days: { [d]: { foods: { brk: [food('mm:a')] }, water: 0 } } })).toBe(s);
  });
});

describe('opening reminders', () => {
  it('are marked shown for the day, so they come back the next day', () => {
    const s = reducer(base(), { type: 'greeted', day: '2026-12-10' });
    expect(s.greetedOn).toBe('2026-12-10');
    expect(reducer(s, { type: 'greeted', day: '2026-12-10' })).toBe(s);
    expect(s.greetedOn === '2026-12-11').toBe(false);
  });
});
