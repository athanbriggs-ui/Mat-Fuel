import { describe, expect, it } from 'vitest';
import { adjustTargets, roleOf, typicalWeek, week, weekStart } from './leniency';
import { planDay } from './dayplan';
import { computeTargets, emptyProfile } from './profile';

const t = { kcal: 1700, P: 128, C: 207, F: 40, floor: 1536 };
const some = { level: 1 as const, day: 0 };

describe('leniency', () => {
  it('off: no flex day and no cut', () => {
    const w = week('2027-03-09', t, { level: 0, day: 0 });
    expect(w.flex).toBeNull();
    expect(roleOf('2027-03-09', w)).toEqual({ role: 'none', delta: 0 });
  });
  it('weeks start on Sunday', () => {
    expect(weekStart('2027-03-10')).toBe('2027-03-07');
    expect(weekStart('2027-03-07')).toBe('2027-03-07');
  });
  it('a week with no matches: six days give up a little, the flex day gets it all back', () => {
    const w = week('2027-03-10', t, some);
    expect(w.flex).toBe('2027-03-07');
    expect(w.cut).toBe(85);
    expect(w.cutDays).toHaveLength(6);
    expect(w.bonus).toBe(510);
    expect(roleOf('2027-03-07', w)).toEqual({ role: 'flex', delta: 510 });
    expect(roleOf('2027-03-12', w)).toEqual({ role: 'cut', delta: -85 });
    expect(typicalWeek(t, 1)).toMatchObject({ most: 1615, flex: 2210, limited: false });
  });
  it('the usual flex day can be any weekday', () => {
    expect(week('2027-03-10', t, { level: 2, day: 5 }).flex).toBe('2027-03-12');
  });
  it('never the 3 days before a weigh-in or a match day; match days keep full calories', () => {
    // Dec 6–8 lead up to the Dec 9 dual; the 10th is the first open day after the usual Sunday
    const w = week('2026-12-08', t, some);
    expect(w.flexible).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(w.flex).toBe('2026-12-10');
    expect(w.cutDays).not.toContain('2026-12-09');
    expect(roleOf('2026-12-09', w).delta).toBe(0);
    // the same steady cut, so a match week's flex day is smaller
    expect(w.cut).toBe(85);
    expect(w.bonus).toBe(85 * 5);
    // moving it onto a day before weigh-in is ignored
    expect(week('2026-12-08', t, some, '2026-12-08').flex).toBe('2026-12-10');
    expect(week('2026-12-08', t, some, '2026-12-12').flex).toBe('2026-12-12');
  });
  it('a week of nothing but weigh-ins and matches has no flex day', () => {
    const w = week('2026-12-16', t, { level: 2, day: 3 });
    expect(w.flex).toBeNull();
    expect(w.cut).toBe(0);
  });
  it('the calorie floor limits the cut', () => {
    const tight = { ...t, floor: 1640 };
    const w = week('2027-03-10', tight, { level: 2, day: 0 });
    expect(w.cut).toBe(60);
    expect(w.limited).toBe(true);
    expect(typicalWeek(tight, 2).limited).toBe(true);
    expect(week('2027-03-10', { ...t, floor: 1700 }, some).flex).toBeNull();
  });
  it('moving calories keeps protein, scales fat and lets carbs take the rest', () => {
    const up = adjustTargets(t, 510);
    expect(up.P).toBe(128);
    expect(up.F).toBe(52);
    expect(up.kcal).toBeGreaterThanOrEqual(2205);
    const down = adjustTargets(t, -85);
    expect(down.P).toBe(128);
    expect(down.kcal).toBeGreaterThanOrEqual(t.floor);
    expect(Math.abs(down.kcal - 1615)).toBeLessThanOrEqual(3);
    expect(adjustTargets(t, -900).kcal).toBeGreaterThanOrEqual(t.floor);
    expect(adjustTargets(t, 0)).toBe(t);
  });
  it('a day\'s plan follows it: the flex day\'s meals are bigger, the week adds up', () => {
    const p = { ...emptyProfile(), weight: 128, goalWeight: 124, goalDate: '2027-04-30', leniency: some };
    const base = computeTargets(p);
    const days = ['2027-03-07', '2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13'];
    const plans = days.map(d => planDay(d, p, {}, base));
    expect(plans[0].lean.role).toBe('flex');
    expect(plans[0].targets.kcal).toBeGreaterThan(base.kcal + 300);
    expect(plans[1].targets.kcal).toBeLessThan(base.kcal);
    const total = plans.reduce((a, x) => a + x.targets.kcal, 0);
    expect(Math.abs(total - base.kcal * 7)).toBeLessThanOrEqual(20);
    expect(plans.every(x => x.targets.P === base.P)).toBe(true);
  });
});

describe('turning leniency on mid-week', () => {
  it('days before it was turned on don\'t pay for a flex day', () => {
    const w = week('2027-03-10', t, { level: 1, day: 0, since: '2027-03-10' });
    expect(w.flex).toBe('2027-03-10');                       // Sunday is past, so the next open day
    expect(w.cutDays).toEqual(['2027-03-11', '2027-03-12', '2027-03-13']);
    expect(w.bonus).toBe(85 * 3);
    expect(roleOf('2027-03-08', w).delta).toBe(0);
  });
  it('turned on on the last day of the week: nothing this week', () => {
    expect(week('2027-03-13', t, { level: 1, day: 6, since: '2027-03-13' }).flex).toBeNull();
  });
});
