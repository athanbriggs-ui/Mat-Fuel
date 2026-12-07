import { describe, expect, it } from 'vitest';
import { computeTargets, emptyProfile, pace } from './profile';
import type { Profile } from '../types';

const today = new Date(2026, 11, 5);
const prof = (o: Partial<Profile>): Profile => ({ ...emptyProfile(), weight: 128, goalWeight: 123, goalDate: '2027-01-02', ...o });

describe('targets from weight and goal', () => {
  it('the spec defaults: 128 → 123 lb gives 1,700 kcal, 128 P / 207 C / 40 F, 76 oz', () => {
    const t = computeTargets(prof({}), today);
    expect([t.kcal, t.P, t.C, t.F, t.waterOz, t.split]).toEqual([1700, 128, 207, 40, 76, 70]);
  });
  it('a slower goal eats more', () => {
    const t = computeTargets(prof({ goalDate: '2027-04-01' }), today);
    expect(t.kcal).toBeGreaterThan(1700);
  });
  it('never deeper than 500 kcal under maintenance, however close the date', () => {
    const t = computeTargets(prof({ goalWeight: 115, goalDate: '2026-12-12' }), today);
    expect(t.maintenance - t.kcal).toBeLessThanOrEqual(520);
    expect(t.pace.level).toBe('tooFast');
  });
  it('never under the floor', () => {
    const t = computeTargets(prof({ weight: 100, goalWeight: 95, goalDate: '2026-12-20' }), today);
    expect(t.kcal).toBeGreaterThanOrEqual(1500);
  });
  it('a custom calorie number under the floor is raised to it', () => {
    const t = computeTargets(prof({ custom: { kcal: 1200 } }), today);
    expect(t.clampedKcal).toBe(true);
    expect(t.kcal).toBeGreaterThanOrEqual(t.floor - 5);
  });
  it('custom macros win, calories follow them', () => {
    const t = computeTargets(prof({ custom: { P: 140, C: 220, F: 45 } }), today);
    expect([t.P, t.C, t.F, t.kcal]).toEqual([140, 220, 45, 140 * 4 + 220 * 4 + 45 * 9]);
  });
  it('calories you set win even when every macro is set: carbs fill the gap', () => {
    const t = computeTargets(prof({ custom: { kcal: 2800, P: 150, C: 250, F: 60 } }), today);
    expect([t.P, t.F, t.filled]).toEqual([150, 60, 'C']);
    expect(Math.abs(t.kcal - 2800)).toBeLessThanOrEqual(4);
  });
  it('calories and carbs set: fat fills the gap', () => {
    const t = computeTargets(prof({ custom: { kcal: 2400, P: 150, C: 300 } }), today);
    expect([t.P, t.C, t.filled]).toEqual([150, 300, 'F']);
    expect(Math.abs(t.kcal - 2400)).toBeLessThanOrEqual(9);
  });
  it('calories, protein and fat set: carbs fill, as before', () => {
    const t = computeTargets(prof({ custom: { kcal: 2400, P: 150, F: 60 } }), today);
    expect(Math.abs(t.kcal - 2400)).toBeLessThanOrEqual(4);
    expect(t.filled).toBeNull();
  });
  it('gaining adds calories, capped', () => {
    const t = computeTargets(prof({ weight: 150, goalWeight: 160, goalDate: '2027-01-01' }), today);
    expect(t.kcal).toBeGreaterThan(t.maintenance);
    expect(t.kcal - t.maintenance).toBeLessThanOrEqual(325);
  });
  it('holding weight eats at maintenance', () => {
    const t = computeTargets(prof({ goalWeight: 128 }), today);
    expect(Math.abs(t.kcal - t.maintenance)).toBeLessThan(30);
    expect(t.pace.direction).toBe('maintain');
  });
});

describe('pace', () => {
  it('flags faster than 1.5% a week', () => {
    expect(pace({ weight: 128, goalWeight: 120, goalDate: '2026-12-19' }, today).level).toBe('tooFast');
  });
  it('1 lb a week at 128 lb is fine', () => {
    expect(pace({ weight: 128, goalWeight: 124, goalDate: '2027-01-02' }, today).level).toBe('ok');
  });
  it('a past date is flagged', () => {
    expect(pace({ weight: 128, goalWeight: 124, goalDate: '2026-12-01' }, today).level).toBe('past');
  });
});

describe('protein, carbs and fat are shares of calories (SPEC.md: ~30 / 49 / 21%)', () => {
  const pctOf = (t: { kcal: number; P: number; C: number; F: number }) => [t.P * 4, t.C * 4, t.F * 9].map(x => Math.round((x * 100) / t.kcal));
  it('changing only calories keeps the spec percentages', () => {
    const t = computeTargets(prof({ custom: { kcal: 2500 } }), today);
    expect(t.kcal).toBeGreaterThanOrEqual(2495);
    expect(t.kcal).toBeLessThanOrEqual(2505);
    expect(pctOf(t)).toEqual([30, 49, 21]);
  });
  it('a heavier wrestler keeps the same percentages', () => {
    expect(pctOf(computeTargets(prof({ weight: 160, goalWeight: 155 }), today))).toEqual([30, 49, 21]);
  });
  it('percentages you type follow your calories', () => {
    const t = computeTargets(prof({ custom: { kcal: 2000 }, customPct: { P: 35, F: 25 } }), today);
    expect([t.P, t.F]).toEqual([175, 56]);
    expect(t.C).toBe(Math.round((2000 - 175 * 4 - 56 * 9) / 4));
  });
  it('all three as percentages add up to the calories', () => {
    const t = computeTargets(prof({ custom: { kcal: 2200 }, customPct: { P: 30, C: 45, F: 25 } }), today);
    expect(Math.abs(t.kcal - 2200)).toBeLessThanOrEqual(10);
    expect(t.filled).toBeNull();
  });
  it('a gram number wins over a percent for the same macro', () => {
    const t = computeTargets(prof({ custom: { P: 140 }, customPct: { P: 40 } }), today);
    expect(t.P).toBe(140);
  });
});
