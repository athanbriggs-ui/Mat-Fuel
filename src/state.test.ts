import { describe, expect, it } from 'vitest';
import { prune, reducer, type AppState } from './state';
import { emptyProfile } from './lib/profile';
import type { AiOption } from './types';

const base = (): AppState => ({ v: 1, profile: emptyProfile(), days: {}, ai: {}, mine: {}, weights: {}, flex: {}, device: 'a'.repeat(24), pantry: [], season: {}, theme: 'auto', prefSig: '' });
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
