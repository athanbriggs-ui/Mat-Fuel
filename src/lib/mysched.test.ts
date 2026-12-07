import { afterEach, describe, expect, it } from 'vitest';
import { activate, clockRange, datesOf, effective, emptySched, eventRows, extraKcal, extraWater, practiceOn, readSched, teamId, type UserSched } from './mysched';
import { dayInfo, setActiveSchedule, upcomingWeighIns } from './schedule';
import { planDay } from './dayplan';
import { computeTargets, emptyProfile } from './profile';

const sched = (o: Partial<UserSched>): UserSched => ({ ...emptySched(), ...o });
afterEach(() => { activate(emptySched()); setActiveSchedule(null); });

describe('the wrestler’s own schedule', () => {
  it('with no changes, every date plans the same as the team’s schedule', () => {
    activate(emptySched());
    expect(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'].map(d => dayInfo(d).kind))
      .toEqual(['practice', 't3', 't2', 't1', 'dual']);
  });
  it('a usual week changes the training days', () => {
    // Sunday first: lifting moves to Saturday
    activate(sched({ week: [{ kind: 'break' }, { kind: 'practice' }, { kind: 'practice' }, { kind: 'practice' }, { kind: 'practice' }, { kind: 'practice' }, { kind: 'lift' }] }));
    expect(dayInfo('2026-12-21').kind).toBe('practice');   // Monday
    expect(dayInfo('2026-12-26').kind).toBe('lift');       // Saturday
  });
  it('one day can change on its own, and can be a day off', () => {
    activate(sched({ days: { '2026-12-22': { kind: 'break' } } }));
    expect(dayInfo('2026-12-22')).toMatchObject({ kind: 'break', offDay: true });
    expect(dayInfo('2026-12-29').kind).toBe('practice');   // the next Tuesday is as usual
  });
  it('days off can be added, and team days off can be practiced on', () => {
    activate(sched({ offAdd: ['2026-12-23'], offDrop: ['2027-01-01'] }));
    expect(dayInfo('2026-12-23').kind).toBe('break');
    expect(dayInfo('2027-01-01').kind).toBe('practice');
  });
  it('skipping an event takes it off the plan, and the next one leads the countdown', () => {
    activate(sched({ skip: [teamId({ start: '2026-12-09' })] }));
    expect(dayInfo('2026-12-09').kind).not.toBe('dual');
    expect(dayInfo('2026-12-09').next?.event.name).toMatch(/Tolton/);
    expect(upcomingWeighIns('2026-12-07').map(x => x.date)[0]).toBe('2026-12-16');
  });
  it('an event’s weigh-in time decides morning or after school', () => {
    activate(sched({ edits: { 't:2026-12-09': { weighTimes: ['07:00'] } } }));
    expect(dayInfo('2026-12-09')).toMatchObject({ kind: 'match', weighIn: 'morning' });
    activate(sched({ edits: { 't:2027-01-09': { weighTimes: ['15:30'] } } }));
    expect(dayInfo('2027-01-09')).toMatchObject({ kind: 'dual', weighIn: 'afternoon' });
  });
  it('an event can move, and the wrestler can add their own', () => {
    const s = sched({ edits: { 't:2026-12-09': { start: '2026-12-10' } }, mine: [{ id: 'm:1', name: 'Open tournament', start: '2026-12-27' }] });
    activate(s);
    expect(dayInfo('2026-12-10').event?.name).toBe('at Moberly');
    expect(dayInfo('2026-12-27')).toMatchObject({ kind: 'match' });
    expect(dayInfo('2026-12-26').kind).toBe('t1');
    const rows = eventRows(s);
    expect(rows.find(r => r.id === 'm:1')).toMatchObject({ mine: true, going: true });
    expect(rows.find(r => r.id === 't:2026-12-09')).toMatchObject({ edited: true });
    expect(effective(s).events.some(e => e.id === 'm:1')).toBe(true);
  });
});

describe('practice times and extras', () => {
  const prof = { ...emptyProfile(), weight: 140, goalWeight: 140 };
  it('practice times give the snacks clock times', () => {
    const week = Array.from({ length: 7 }, (_, i) => (i === 0 ? { kind: 'break' as const } : { kind: 'practice' as const, start: '15:15', end: '17:45' }));
    activate(sched({ week }));
    const p = planDay('2026-12-21', prof);
    expect(p.slots.find(s => s.id === 'pre')?.at).toBe('12:15–1:15 pm');
    expect(p.slots.find(s => s.id === 'post')?.at).toBe('by 6:30 pm');
    expect(p.slots.find(s => s.id === 'brk')?.at).toBeUndefined();
  });
  it('a one-off day without times keeps the usual times', () => {
    const s = sched({ week: Array.from({ length: 7 }, () => ({ kind: 'practice' as const, start: '06:00', end: '07:30' })), days: { '2026-12-22': { kind: 'lift' } } });
    expect(practiceOn('2026-12-22', s)).toMatchObject({ kind: 'lift', start: '06:00' });
  });
  it('an extra adds the food and water it takes, and only on its days', () => {
    const run = { id: 'x:1', type: 'Run', days: [1], start: '06:30', min: 30, level: 1 as const };
    activate(sched({ extras: [run] }));
    const base = computeTargets(prof);
    const mon = planDay('2026-12-21', prof, {}, base), tue = planDay('2026-12-22', prof, {}, base);
    const plain = planDay('2026-12-21', prof, {}, base, emptySched());   // the same Monday with no extras
    expect(mon.extraKcal).toBe(extraKcal(run, 140));
    expect(mon.extraKcal).toBeGreaterThan(100);
    expect(mon.targets.kcal - plain.targets.kcal).toBeGreaterThanOrEqual(mon.extraKcal - 10);
    expect(mon.targets.P).toBe(plain.targets.P);
    expect(mon.waterTarget - plain.waterTarget).toBe(extraWater(run));
    expect(tue.extras).toEqual([]);
  });
  it('extras skip match days, and harder or longer burns more', () => {
    expect(extraKcal({ min: 60, level: 2 }, 140)).toBeGreaterThan(extraKcal({ min: 60, level: 0 }, 140));
    expect(extraKcal({ min: 60, level: 1 }, 140)).toBeGreaterThan(extraKcal({ min: 30, level: 1 }, 140));
    activate(sched({ extras: [{ id: 'x:1', type: 'Run', days: [3], start: '', min: 30, level: 1 }] }));
    expect(planDay('2026-12-09', prof).extras).toEqual([]);   // Wednesday, at Moberly
  });
});

describe('reading a saved schedule', () => {
  it('drops what doesn’t make sense and keeps the rest', () => {
    const s = readSched({
      week: [{ kind: 'nap' }, { kind: 'practice', start: '25:00', end: '17:00' }, ...Array(5).fill({ kind: 'lift' })],
      days: { 'nope': { kind: 'break' }, '2026-12-22': { kind: 'break', start: '15:00' } },
      extras: [{ type: 'Run', days: [1, 9], min: 30, level: 1 }, { type: '', days: [1], min: 30 }, { type: 'Swim', days: [], min: 30 }],
      skip: ['t:2026-12-09', 'bad'], mine: [{ name: 'Open', start: '2026-12-27', end: '2026-12-20' }],
    });
    expect(s.week?.[0]).toEqual({ kind: 'break' });             // unknown kind: the team's
    expect(s.week?.[1]).toEqual({ kind: 'practice', end: '17:00' });
    expect(s.days).toEqual({ '2026-12-22': { kind: 'break' } });
    expect(s.extras).toHaveLength(1);
    expect(s.extras[0].days).toEqual([1]);
    expect(s.skip).toEqual(['t:2026-12-09']);
    expect(s.mine[0]).toMatchObject({ name: 'Open', start: '2026-12-27' });
    expect(s.mine[0].end).toBeUndefined();
    expect(readSched(null)).toEqual(emptySched());
  });
});

describe('clock helpers', () => {
  it('formats times and ranges', () => {
    expect(clockRange('15:15', '17:45')).toBe('3:15–5:45 pm');
    expect(clockRange('11:30', '13:00')).toBe('11:30 am–1:00 pm');
    expect(clockRange('06:00')).toBe('6:00 am');
    expect(datesOf('2026-12-18', '2026-12-19')).toEqual(['2026-12-18', '2026-12-19']);
  });
});

describe('typed times', () => {
  it('reads the team schedule’s times', async () => {
    const { toHM } = await import('./mysched');
    expect(toHM('5:00 pm')).toBe('17:00');
    expect(toHM('12:30 am')).toBe('00:30');
    expect(toHM('7am')).toBe('07:00');
    expect(toHM('09:15')).toBe('09:15');
    expect(toHM('TBD')).toBe('');
  });
});
