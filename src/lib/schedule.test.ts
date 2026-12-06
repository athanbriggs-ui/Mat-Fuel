import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { EVENTS } from '../data/schedule';
import { dayTarget, hasPhases } from './calc';
import { computeTargets, emptyProfile, parseDate } from './profile';
import { reference, scaleDay } from './scale';
import { dayInfo, dayNotes, dayType, dualDay, road, seasonEnd, upcomingWeighIns } from './schedule';

const kind = (d: string) => dayInfo(d).kind;

describe('the team schedule', () => {
  it('is in order and each event ends on or after it starts', () => {
    for (let i = 0; i < EVENTS.length; i++) {
      const e = EVENTS[i];
      expect(parseDate(e.start)).toBeTruthy();
      if (e.end) expect(e.end > e.start).toBe(true);
      if (i) expect(e.start > (EVENTS[i - 1].end ?? EVENTS[i - 1].start)).toBe(true);
    }
  });
  it('weekdays match the printed schedule (Saturday tournaments, Fri–Sat weekends)', () => {
    const wd = (d: string) => parseDate(d)!.getDay();
    expect(wd('2027-01-09')).toBe(6);
    expect(wd('2027-01-16')).toBe(6);
    expect([wd('2027-01-22'), wd('2027-01-23')]).toEqual([5, 6]);
    expect(wd('2027-01-13')).toBe(3);
  });
});

describe('each date gets its plan from the schedule', () => {
  it('the week to the first dual', () => {
    expect(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'].map(kind))
      .toEqual(['practice', 't3', 't2', 't1', 'dual']);
  });
  it('weeknight events weigh in after school; Saturdays and later days in the morning', () => {
    expect(kind('2026-12-09')).toBe('dual');     // Wed at Moberly
    expect(kind('2027-01-09')).toBe('match');    // Sat Buffalo
    expect(dayInfo('2026-12-18')).toMatchObject({ kind: 'dual', eventDay: 1, eventDays: 2 });   // Fri, Katy Trail
    expect(dayInfo('2026-12-19')).toMatchObject({ kind: 'match', eventDay: 2, weighIn: 'morning' });
    expect(dayInfo('2027-02-26')).toMatchObject({ kind: 'match', eventDay: 2, eventDays: 3 });
  });
  it('back-to-back events: the day between is the day before weigh-in', () => {
    expect(['2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16'].map(kind)).toEqual(['dual', 'dual', 't1', 'match']);
    expect(kind('2026-12-17')).toBe('t1');
  });
  it('days far from a weigh-in follow the weekly pattern, with holidays off', () => {
    expect(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'].map(kind)).toEqual(['break', 'lift', 'practice', 'lift']);
    expect(kind('2026-12-25')).toBe('break');
  });
  it('a day before weigh-in on a Sunday says there is no practice', () => {
    const i = dayInfo('2027-02-07');
    expect(i).toMatchObject({ kind: 't2', offDay: true });
    expect(dayNotes(i).join(' ')).toMatch(/No practice today/);
  });
  it('day 1 of a tournament warns about weighing in again', () =>
    expect(dayNotes(dayInfo('2027-01-22')).join(' ')).toMatch(/weigh in again tomorrow/));
  it('after state, the season is over', () => {
    expect(seasonEnd()).toBe('2027-02-27');
    expect(dayInfo('2027-03-01')).toMatchObject({ afterSeason: true, kind: 'lift' });
  });
});

describe('the road to weigh-in', () => {
  it('from today to the next event', () =>
    expect(road('2026-12-05', '2026-12-05')).toEqual(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']));
  it('a later stretch starts the day after the last event and ends on the last day of the next one', () =>
    expect(road('2027-01-20', '2026-12-05')).toEqual(['2027-01-17', '2027-01-18', '2027-01-19', '2027-01-20', '2027-01-21', '2027-01-22', '2027-01-23']));
  it('never shows days before today', () => expect(road('2026-12-08', '2026-12-07')[0]).toBe('2026-12-07'));
  it('upcoming weigh-ins for the goal dropdown', () => {
    const w = upcomingWeighIns('2027-01-14');
    expect(w[0].date).toBe('2027-01-16');
    expect(w.at(-1)!.date).toBe('2027-02-25');
  });
});

describe('match day with an after-school weigh-in', () => {
  const dual = dualDay(plan);
  it('keeps breakfast and lunch (no going hungry until weigh-in)', () => {
    expect(dual.slots.map(s => s.id)).toEqual(['brk', 'lun', 'mw', 'mb', 'mz']);
    expect(dual.slots[0].options).toEqual(plan.days.find(d => d.id === 't1')!.slots[0].options);   // low-fiber breakfasts
  });
  it('lands on the same calories as every other day', () => {
    const p = { ...emptyProfile(), weight: 128, goalWeight: 123, goalDate: '2027-01-02' };
    const t = computeTargets(p, new Date(2026, 11, 5));
    const tot = dayTarget(scaleDay(dual, t, reference(plan)));
    expect(Math.round(tot.kcal)).toBe(1700);
    expect(hasPhases(dual)).toBe(false);
  });
  it('dayType picks the right plan for each kind', () => {
    expect(dayType('t2', plan).id).toBe('t2');
    expect(dayType('dual', plan).id).toBe('dual');
  });
});
