// Which plan each date gets, from the schedule. Nobody picks a day type: the calendar does.
// The schedule is the team's, with the wrestler's own changes on top (see mysched.ts): App sets it with setActiveSchedule.
import { DAYS_OFF, EVENTS, WEEK, type TeamEvent, type WeighIn } from '../data/schedule';
import type { DayType, Plan, Slot } from '../types';
import { dayTarget } from './calc';
import { addDays, isoDate, parseDate } from './profile';

export type Kind = 'practice' | 'lift' | 'break' | 't3' | 't2' | 't1' | 'match' | 'dual';
export type WeekKind = 'practice' | 'lift' | 'break';

/** The schedule the plan follows: events, the weekly pattern (Sunday first), days off, and one-off changes to a day. */
export interface Config { events: TeamEvent[]; week: readonly WeekKind[]; offs: readonly string[]; days: Record<string, { kind: WeekKind }> }
const TEAM: Config = { events: EVENTS, week: WEEK, offs: DAYS_OFF, days: {} };
let active: Config = TEAM;
/** Use this schedule for every date from now on (null: the team's as printed). */
export function setActiveSchedule(c: Config | null) { active = c ?? TEAM; }
export const activeEvents = () => active.events;
/** No practice that day by the usual week, a day off or a one-off change (events aside). */
export function restDay(date: string, c: Config = active) {
  const one = c.days[date];
  if (one) return one.kind === 'break';
  return c.offs.includes(date) || c.week[parseDate(date)!.getDay()] === 'break';
}
/** The usual kind of training that day, before events and weigh-ins are counted. */
export function weekKind(date: string, c: Config = active): WeekKind {
  const one = c.days[date];
  if (one) return one.kind;
  return c.offs.includes(date) ? 'break' : c.week[parseDate(date)!.getDay()];
}

export const KIND_SHORT: Record<Kind, string> = {
  practice: 'Practice', lift: 'Lift', break: 'Rest', t3: 'T–3', t2: 'T–2', t1: 'T–1', match: 'Match', dual: 'Match',
};
export const KIND_LONG: Record<Kind, string> = {
  practice: 'Practice day', lift: 'Practice + lift day', break: 'Rest day',
  t3: '3 days before weigh-in', t2: '2 days before weigh-in', t1: 'Day before weigh-in',
  match: 'Match day', dual: 'Match day',
};

export interface Next { event: TeamEvent; date: string; days: number }
export interface DayInfo {
  date: string;
  kind: Kind;
  event?: TeamEvent;      // on a match day
  eventDay?: number;      // 1-based, for events over several days
  eventDays?: number;
  weighIn?: WeighIn;
  next?: Next;            // the next weigh-in after this date (not set on match days)
  offDay: boolean;        // no practice by the weekly pattern
  afterSeason: boolean;
}

const sorted = (events: TeamEvent[]) => [...events].sort((a, b) => a.start.localeCompare(b.start));
const lastDay = (e: TeamEvent) => e.end ?? e.start;
const shift = (iso: string, n: number) => isoDate(addDays(parseDate(iso)!, n));
export const daysBetween = (a: string, b: string) => Math.round((parseDate(b)!.getTime() - parseDate(a)!.getTime()) / 864e5);
export const todayIso = () => isoDate(new Date());

export function eventDates(e: TeamEvent): string[] {
  const out: string[] = [];
  for (let d = e.start; d <= lastDay(e); d = shift(d, 1)) out.push(d);
  return out;
}

/** A clock time ("HH:MM") → a morning or after-school weigh-in, the way the plan times meals: before noon is morning. */
export const weighInOf = (t: string): WeighIn => (Number(t.slice(0, 2)) < 12 ? 'morning' : 'afternoon');
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function weighInFor(e: TeamEvent, i: number): WeighIn {
  const t = e.weighTimes?.[i];
  if (t && HM.test(t)) return weighInOf(t);
  if (e.weighIn?.[i]) return e.weighIn[i];
  if (i > 0) return 'morning';
  const wd = parseDate(e.start)!.getDay();
  return wd === 0 || wd === 6 ? 'morning' : 'afternoon';
}
export const weighInWords = (w: WeighIn) => (w === 'morning' ? 'weigh-in in the morning' : 'weigh-in after school');

export function seasonEnd(events = active.events) {
  return sorted(events).reduce((m, e) => (lastDay(e) > m ? lastDay(e) : m), '');
}

export function dayInfo(date: string, events = active.events): DayInfo {
  const offDay = restDay(date);
  const list = sorted(events);
  for (const e of list) {
    const ds = eventDates(e), i = ds.indexOf(date);
    if (i < 0) continue;
    const w = weighInFor(e, i);
    return { date, kind: w === 'afternoon' ? 'dual' : 'match', event: e, eventDay: i + 1, eventDays: ds.length, weighIn: w, offDay, afterSeason: false };
  }
  const nx = list.find(e => e.start > date);
  const next = nx ? { event: nx, date: nx.start, days: daysBetween(date, nx.start) } : undefined;
  let kind: Kind = weekKind(date);
  if (next && next.days <= 3) kind = `t${next.days}` as Kind;
  return { date, kind, next, offDay, afterSeason: !nx && date > seasonEnd(list) };
}

/** The days from the last event (or today) up to and through the next weigh-in that the date leads to. */
export function road(date: string, today: string, events = active.events): string[] {
  const list = sorted(events);
  const e = list.find(x => lastDay(x) >= date);
  if (!e) return [];
  const prev = [...list].reverse().find(x => lastDay(x) < e.start);
  let from = prev ? shift(lastDay(prev), 1) : today;
  if (from < today) from = today;
  const out: string[] = [];
  for (let d = from; d <= lastDay(e); d = shift(d, 1)) out.push(d);
  return out;
}

/** The weigh-ins still ahead, for the goal-date dropdown. */
export function upcomingWeighIns(today: string, events = active.events) {
  return sorted(events).filter(e => e.start > today).map(e => ({ date: e.start, event: e }));
}

export const niceDate = (iso: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  parseDate(iso)!.toLocaleDateString('en-US', o);
export function dateRange(e: TeamEvent) {
  if (!e.end) return niceDate(e.start);
  const a = parseDate(e.start)!, b = parseDate(e.end)!;
  const m = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' });
  return m(a) === m(b) ? `${m(a)} ${a.getDate()}–${b.getDate()}` : `${m(a)} ${a.getDate()} – ${m(b)} ${b.getDate()}`;
}
export const eventTitle = (e: TeamEvent) => `${e.name}${e.vs?.length ? ` (vs ${e.vs.join(' and ')})` : ''}`;

/**
 * Match day when weigh-in is after school (weeknight duals and tris, a tournament's Friday).
 * Appendix A's match day starts at weigh-in, which would mean no breakfast or lunch on these days,
 * so this keeps the day-before-weigh-in breakfast and lunch (low-fiber) and then the match-day meals.
 * Slot targets are lifted evenly (k) so the day lands on the same calories as every other day.
 */
export function dualDay(plan: Plan): DayType {
  const t1 = plan.days.find(d => d.id === 't1')!, m = plan.days.find(d => d.id === 'match')!;
  const s = (d: DayType, id: string) => d.slots.find(x => x.id === id)!;
  const slots: Slot[] = [
    { ...s(t1, 'brk'), phase: null, time: 'Morning, before school',
      why: 'Low-fiber and light on the scale, like the day before weigh-in. Don’t skip it: tonight’s matches run on today’s food.' },
    { ...s(t1, 'lun'), phase: null, time: 'Lunch, at least 3 hours before weigh-in',
      why: 'Low-fiber carbs and protein that weigh little for their calories, eaten early enough to be digested by weigh-in.' },
    { ...s(m, 'mw') },
    { ...s(m, 'mb'), label: 'Before and between matches', mult: 1, time: 'Before your match, and in each gap at a tri or quad',
      why: 'Fast carbs only, about 25 g, no protein, so the fuel is in you and not sitting in your stomach when you wrestle.' },
    { ...s(m, 'mz'), time: 'Within an hour (dinner)', why: 'Dinner: a full protein and carb meal to start recovery.' },
  ];
  const k = dayTarget(plan.days[0].slots).kcal / dayTarget(slots).kcal;
  return {
    id: 'dual', tab: 'Match', title: 'Match day, weigh-in after school',
    why: 'Weigh-in is after school, so the day starts like the day before weigh-in: a low-fiber breakfast and lunch that are light on the scale, at your normal times. Don’t skip them. After weigh-in, refuel light, have fast carbs before your match, then eat a real dinner. Your full 1,700 calories, never less.',
    water: m.water,
    tips: ['Ask your coach for the exact weigh-in time, and eat lunch at least 3 hours before it.', ...m.tips],
    slots: slots.map(x => ({ ...x, k })),
  };
}

let dual: DayType | null = null;
export function dayType(kind: Kind, plan: Plan): DayType {
  if (kind === 'dual') return (dual ??= dualDay(plan));
  return plan.days.find(d => d.id === kind) ?? plan.days[0];
}

/** Extra lines for the "why this day" card. */
export function dayNotes(i: DayInfo): string[] {
  const n: string[] = [];
  if (i.event && i.eventDay! < i.eventDays!)
    n.push('You weigh in again tomorrow morning. Keep tonight’s food low-fiber, like the day before weigh-in, and keep drinking normally.');
  if (i.event?.note) n.push(`${i.event.note}.`);
  if (/^t\d$/.test(i.kind) && i.offDay)
    n.push('No practice today. Eat these meals at your normal times; “before practice” just means earlier in the day.');
  if (i.afterSeason) n.push('The season is over. Your plan follows a normal training week now.');
  return n;
}
