import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN, EVENTS } from '../data/schedule';
import { activate, emptySched, eventRows } from './mysched';
import { dayInfo } from './schedule';
import { applyTeamSched, cleanTeamSched, currentTeamSched } from './teamsched';

const coach = (events: object[], extra: object = {}) => cleanTeamSched({ events, daysOff: [], at: '2026-12-10T12:00:00Z', ...extra })!;

afterEach(() => { applyTeamSched(null); activate(emptySched()); });

describe('the team schedule a coach saved', () => {
  it('replaces the printed one: a moved meet moves every wrestler\'s match day and lead-up', () => {
    expect(dayInfo('2026-12-16').kind).toBe('dual');   // printed: Tolton / Kirksville / Macon on Wed Dec 16
    const t = coach(currentTeamSched().events.map(e => (e.key === '2026-12-16' ? { ...e, start: '2026-12-17' } : e)));
    applyTeamSched(t); activate(emptySched());
    expect(dayInfo('2026-12-16').kind).toBe('t1');
    expect(dayInfo('2026-12-17').event?.name).toBe('Tolton / Kirksville / Macon');
  });
  it('keeps a wrestler\'s own changes on a meet the coach moved (same event id)', () => {
    const s = { ...emptySched(), skip: ['t:2026-12-16'] };
    applyTeamSched(coach(currentTeamSched().events.map(e => (e.key === '2026-12-16' ? { ...e, start: '2026-12-17' } : e))));
    activate(s);
    const row = eventRows(s).find(r => r.id === 't:2026-12-16')!;
    expect(row.event.start).toBe('2026-12-17');
    expect(row.going).toBe(false);
    expect(dayInfo('2026-12-17').kind).not.toBe('dual');   // they said they're not wrestling in it
  });
  it('adds days off and a new usual week', () => {
    applyTeamSched(coach([], { daysOff: ['2027-03-03'], week: ['break', 'break', 'break', 'break', 'break', 'break', 'break'] }));
    activate(emptySched());
    expect(dayInfo('2027-03-03').offDay).toBe(true);
    expect(dayInfo('2027-03-02').offDay).toBe(true);
  });
  it('none saved (or turned off): back to the printed schedule exactly', () => {
    applyTeamSched(coach([{ start: '2027-03-01', name: 'Only one' }]));
    expect(EVENTS).toHaveLength(1);
    applyTeamSched(null);
    expect(EVENTS).toEqual(BUILTIN.events);
  });
  it('ignores a broken schedule', () => {
    expect(cleanTeamSched({ events: 'x', at: '' })).toBeNull();
    expect(cleanTeamSched({ events: [{ name: '', start: '2027-01-01' }, { name: 'Ok', start: '2027-01-02', end: '2026-01-01' }], at: 'x' })!.events)
      .toEqual([{ name: 'Ok', start: '2027-01-02', key: '2027-01-02' }]);
  });
});
