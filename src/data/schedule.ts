// The team's 2026–27 schedule. Every day's meal plan comes from it: match days, the three days
// before each weigh-in, and a normal training week in between. Edit this file when the schedule changes,
// or the coach changes it for everyone from the coach view (saved on the team server).

export type WeighIn = 'morning' | 'afternoon';

export interface TeamEvent {
  start: string;          // yyyy-mm-dd
  end?: string;           // last day, for events over more than one day
  name: string;
  vs?: string[];          // the teams you wrestle at a tri or quad
  where?: string;
  time?: string;          // first match, when the schedule gives one
  home?: boolean;
  /** Weigh-in time per day. Left out: after school on a weekday, in the morning on a weekend or a tournament's later days. */
  weighIn?: WeighIn[];
  /** Weigh-in clock time per day ("HH:MM", or "" for not known), when the wrestler set it. Before noon counts as a morning weigh-in. */
  weighTimes?: string[];
  note?: string;
  key?: string;           // a team event's lasting id when the coach saved the schedule (its first date then); left out: its start date
  id?: string;            // set on the events the app works with: "t:<start>" for the team's, "m:…" for the wrestler's own
  mine?: boolean;         // an event the wrestler added
}

export const SEASON = '2026–27';

export const EVENTS: TeamEvent[] = [
  { start: '2026-12-09', name: 'at Moberly' },
  { start: '2026-12-16', name: 'Tolton / Kirksville / Macon' },
  { start: '2026-12-18', end: '2026-12-19', name: 'Battle on the Katy Trail', where: 'Sedalia, Mathewson Center (Lathrop hosts)' },
  { start: '2027-01-06', name: 'Camdenton Tri', vs: ['Camdenton', 'Smith-Cotton'] },
  { start: '2027-01-09', name: 'Buffalo Tournament' },
  { start: '2027-01-13', name: 'North Callaway', time: '5:00 pm', home: true },
  { start: '2027-01-14', name: 'at Richmond', time: '5:00 pm' },
  { start: '2027-01-16', name: 'Owensville Tournament' },
  { start: '2027-01-22', end: '2027-01-23', name: 'Hickman Tournament' },
  { start: '2027-01-26', name: 'Hallsville', time: '5:00 pm', home: true },
  { start: '2027-01-29', end: '2027-01-30', name: 'Lydia’s Lights Varsity Tournament', where: 'Blue Springs South' },
  { start: '2027-02-09', name: 'Osage Tri' },
  { start: '2027-02-12', end: '2027-02-13', name: 'Class 2 District 2 Tournament' },
  { start: '2027-02-25', end: '2027-02-27', name: 'Class 2 State Tournament', note: 'For state qualifiers' },
];

/** Days with no event: which plan each weekday gets, Sunday first. */
export const WEEK: ('practice' | 'lift' | 'break')[] = ['break', 'lift', 'practice', 'lift', 'practice', 'practice', 'practice'];

/** No practice on these days. */
export const DAYS_OFF = ['2026-12-25', '2027-01-01'];

// The coach can save a new team schedule on the team server; the app then swaps these lists' contents (src/lib/teamsched.ts).
// These copies keep the schedule as printed here, the fallback when there is none.
export const BUILTIN = { events: EVENTS.map(e => ({ ...e })), daysOff: [...DAYS_OFF], week: [...WEEK] };
