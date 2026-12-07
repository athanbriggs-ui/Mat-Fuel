import { describe, expect, it } from 'vitest';
import { betweenMatches, refuelFor } from './refuel';

describe('refuel after weigh-in (Wrestling Nutrition guide)', () => {
  it('matches the guide’s four worked examples', () => {
    expect(refuelFor('07:00', '08:00')).toMatchObject({ minutes: 60, carbs: 60, protein: null, window: { id: 'w1' } });
    expect(refuelFor('07:00', '09:00')).toMatchObject({ minutes: 120, carbs: 120, protein: null, window: { id: 'w2' } });
    expect(refuelFor('07:00', '11:00')).toMatchObject({ minutes: 240, carbs: 240, protein: [40, 80], window: { id: 'w3' } });
    expect(refuelFor('18:00', '09:00')).toMatchObject({ overnight: true, carbs: 360, protein: [60, 60], window: { id: 'w4' } });
  });
  it('a third of the carbs from fruit, water and salt right off the scale', () => {
    expect(refuelFor('07:00', '08:30')).toMatchObject({ carbs: 90, fromFruit: 30, waterOz: 28, saltG: 1 });
  });
  it('no times, no plan', () => expect(refuelFor('', '09:00')).toBeNull());
  it('between matches: 1 g a minute, protein only past 4 hours, 16 oz + 500 mg salt a match', () => {
    expect(betweenMatches(45)).toEqual({ carbs: 45, protein: false, waterOz: 16, saltMg: 500 });
    expect(betweenMatches(300).protein).toBe(true);
  });
});
