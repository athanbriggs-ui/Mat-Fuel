import { describe, expect, it } from 'vitest';
import { buildShared, hash } from './share';
import { review, readShared, sortReviews, toCsv } from './coach';
import { weekChange } from './weights';
import { emptyProfile } from './profile';
import { planDay } from './dayplan';
import type { AppState } from '../state';
import { emptySched } from './mysched';

const profile = { ...emptyProfile(), weight: 130, goalWeight: 125, goalDate: '2026-12-16', favorites: ['Tacos'], avoid: 'peanuts', reminders: 'Keep going',
  goals: ['make-weight'], share: { on: true, name: 'Sam', code: 'MATS' } };
const state = (): AppState => {
  const date = '2026-12-04';
  const slot = planDay(date, profile).slots[0];
  return {
    v: 1, profile, ai: {}, mine: {}, flex: {}, device: 'b'.repeat(24), pantry: [], season: {}, theme: 'auto', prefSig: '',
    sched: emptySched(), recent: [], favorites: [], seen: {}, done: [], streakOn: true, munch: null, team: null, greetedOn: '',
    weights: { '2026-09-01': 140, '2026-11-27': 131.5, '2026-12-04': 130 },
    days: {
      [date]: { sel: { [slot.id]: `lib:${slot.options[0]}`, lun: 'lib:l1' }, ate: { [slot.id]: true }, foods: {}, water: 40, shown: {}, off: {} },
      '2026-12-03': { sel: { brk: 'lib:b1' }, ate: {}, foods: {}, water: 0, shown: {}, off: {} },   // only planned: left out
      '2026-11-01': { sel: {}, ate: {}, foods: {}, water: 30, shown: {}, off: {} },          // too old: left out
    },
  };
};

describe('what the coach gets', () => {
  it('numbers and meal names only: no favorites, foods to avoid or reminders', () => {
    const d = buildShared(state(), '2026-12-05')!;
    const text = JSON.stringify(d);
    expect(text).not.toMatch(/Tacos|peanuts|Keep going|MATS/);
    expect(d.weight).toBe(130);
    expect(d.goalEvent).toMatch(/Tolton/);
    expect(Object.keys(d.weights)).toEqual(['2026-11-27', '2026-12-04']);
    expect(d.days.map(x => x.date)).toEqual(['2026-12-04']);
    const day = d.days[0];
    expect(day.kind).toBe('practice');
    expect(day.meals).toHaveLength(1);
    expect(day.ate.kcal).toBeGreaterThan(0);
    expect(day.plan.kcal).toBeGreaterThan(day.ate.kcal);
    expect(day.water).toBe(40);
    expect(day.waterTarget).toBeGreaterThan(60);
  });
  it('the same log hashes the same', () => {
    const a = JSON.stringify(buildShared(state(), '2026-12-05'));
    expect(hash(a)).toBe(hash(JSON.stringify(buildShared(state(), '2026-12-05'))));
    expect(hash(a)).not.toBe(hash(a + ' '));
  });
});

describe('weekly change', () => {
  it('compares against the weigh-in closest to a week before', () => {
    expect(weekChange({ '2026-11-27': 131.5, '2026-12-04': 130 })).toMatchObject({ lb: -1.5, span: 7, perWeek: -1.5 });
  });
  it('ignores weigh-ins only a day or two apart', () => {
    expect(weekChange({ '2026-12-03': 132, '2026-12-04': 130 })).toBeNull();
  });
});

describe('coach view', () => {
  const row = (name: string, data: unknown) => ({ id: 'c'.repeat(24), name, updated: '2026-12-05T12:00:00Z', data: data as never });
  it('reads a log and flags fast loss, low calories and low water', () => {
    const d = buildShared(state(), '2026-12-05')!;
    d.weights = { '2026-11-28': 134, '2026-12-05': 130 };   // 4 lb in a week: about 3%
    const low = { ...d.days[0], ate: { ...d.days[0].ate, kcal: 600 }, water: 10 };
    d.days = [{ ...low, date: '2026-12-02' }, { ...low, date: '2026-12-03' }, { ...low, date: '2026-12-04' }];
    const r = review(row('Sam', d), '2026-12-05')!;
    expect(r.weight).toBe(130);
    expect(r.toGo).toBe(5);
    const text = r.flags.map(f => f.text).join(' | ');
    expect(text).toMatch(/Losing 4 lb a week/);
    expect(text).toMatch(/under 75% of plan calories on 3/);
    expect(text).toMatch(/under half their water on 3/);
  });
  it('a goal that asks for more than 1.5% a week is flagged', () => {
    const d = buildShared(state(), '2026-12-05')!;   // 5 lb in 11 days at 130 lb
    expect(review(row('Sam', d), '2026-12-05')!.flags.map(f => f.text)).toContain('Goal asks for more than 1.5% a week');
  });
  it('says when nothing has been logged lately', () => {
    const d = buildShared(state(), '2026-12-05')!;
    expect(review(row('Sam', d), '2026-12-09')!.flags.map(f => f.text)).toContain('Nothing logged in 5 days');
  });
  it('survives a broken log', () => {
    expect(review(row('X', null), '2026-12-05')).toBeNull();
    const r = review(row('X', { weights: { bad: 'x', '2026-12-01': 150 }, days: [{ date: 'nope' }, { date: '2026-12-01', meals: 'x' }] }), '2026-12-05')!;
    expect(r.weight).toBe(150);
    expect(r.data.days).toHaveLength(1);
    expect(r.data.days[0].meals).toEqual([]);
    expect(readShared('text')).toBeNull();
  });
  it('flagged wrestlers come first, then by name', () => {
    const d = buildShared(state(), '2026-12-05')!;
    const quiet = { ...review(row('Avery', d), '2026-12-05')!, flags: [] };
    const flagged = { ...review(row('Zed', d), '2026-12-05')!, flags: [{ level: 'warn' as const, text: 'x' }] };
    expect(sortReviews([quiet, flagged]).map(r => r.name)).toEqual(['Zed', 'Avery']);
  });
  it('CSV: one row per day, and no formulas', () => {
    const d = buildShared(state(), '2026-12-05')!;
    const csv = toCsv([review(row('=HYPERLINK("x")', d), '2026-12-05')!]);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toMatch(/^name,date,day/);
    expect(lines).toHaveLength(3);   // 11-27 weigh-in, 12-04 weigh-in and meals
    expect(lines[1].startsWith('"\'=HYPERLINK')).toBe(true);
  });
});
