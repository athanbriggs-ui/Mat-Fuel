// The wrestler's own schedule, on top of the team's: their usual practice week and times, one-off changes to a day,
// extra days off, extra training ("extras"), and changes to events (not wrestling in one, different times, their own events).
// Edits change only this wrestler's plan. Extras only ever add food.
import { DAYS_OFF, EVENTS, WEEK, type TeamEvent } from '../data/schedule';
import { setActiveSchedule, type Config, type WeekKind } from './schedule';
import { addDays, isoDate, parseDate } from './profile';

export type { WeekKind };
/** One day of practice: what kind, and when (24-hour "HH:MM"; left out when the wrestler hasn't said). */
export interface PracticeDay { kind: WeekKind; start?: string; end?: string; noExtras?: boolean }
export type ExtraLevel = 0 | 1 | 2;
export interface Extra { id: string; type: string; days: number[]; start: string; min: number; level: ExtraLevel }
export interface EventEdit { name?: string; start?: string; end?: string; where?: string; time?: string; weighTimes?: string[] }
export interface MyEvent { id: string; name: string; start: string; end?: string; where?: string; time?: string; weighTimes?: string[] }
export interface UserSched {
  week: PracticeDay[] | null;            // Sunday first; null = the team's pattern, times not set
  days: Record<string, PracticeDay>;     // yyyy-mm-dd → a change to just that day
  extras: Extra[];
  offAdd: string[];                      // days off the wrestler added
  offDrop: string[];                     // team days off they practice on anyway
  skip: string[];                        // team events (by id) they aren't wrestling in
  edits: Record<string, EventEdit>;      // team event id → their changes
  mine: MyEvent[];                       // events they added (an open tournament, a club event)
}

export const emptySched = (): UserSched => ({ week: null, days: {}, extras: [], offAdd: [], offDrop: [], skip: [], edits: {}, mine: [] });
export const teamId = (e: Pick<TeamEvent, 'start' | 'key'>) => `t:${e.key ?? e.start}`;

export const EXTRA_TYPES = ['Run', 'Lift', 'Club practice', 'Conditioning', 'Other sport'] as const;
export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
/** Calories per kg per hour above resting (MET − 1): easy ≈ 4 METs, medium ≈ 6, hard ≈ 8. */
const NET_MET = [3, 5, 7];
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekdayName = (i: number) => WEEKDAY[i];

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const KINDS: WeekKind[] = ['practice', 'lift', 'break'];
const str = (v: unknown, max = 60) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const time = (v: unknown) => (typeof v === 'string' && HM.test(v) ? v : undefined);
const iso = (v: unknown) => (typeof v === 'string' && ISO.test(v) && parseDate(v) ? v : undefined);
const times = (v: unknown) => (Array.isArray(v) ? v.slice(0, 4).map(t => time(t) ?? '') : undefined);

function readDay(v: unknown): PracticeDay | null {
  if (!v || typeof v !== 'object') return null;
  const x = v as Record<string, unknown>;
  const kind = KINDS.includes(x.kind as WeekKind) ? (x.kind as WeekKind) : null;
  if (!kind) return null;
  const s = time(x.start), e = time(x.end);
  return { kind, ...(kind !== 'break' && s ? { start: s } : {}), ...(kind !== 'break' && e ? { end: e } : {}), ...(x.noExtras ? { noExtras: true } : {}) };
}

/** Reads a saved schedule defensively (it came from storage, so anything could be missing). */
export function readSched(v: unknown): UserSched {
  const e = emptySched();
  if (!v || typeof v !== 'object') return e;
  const x = v as Record<string, any>;
  const week = Array.isArray(x.week) && x.week.length === 7 ? x.week.map((d: unknown, i: number) => readDay(d) ?? { kind: WEEK[i] }) : null;
  const days: Record<string, PracticeDay> = {};
  if (x.days && typeof x.days === 'object') for (const [k, d] of Object.entries(x.days)) { const r = readDay(d); if (iso(k) && r) days[k] = r; }
  const extras: Extra[] = (Array.isArray(x.extras) ? x.extras : []).slice(0, 20).flatMap((y: any): Extra[] => {
    const days = Array.isArray(y?.days) ? [...new Set<number>(y.days.filter((n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6))] : [];
    const min = Math.round(Number(y?.min));
    if (!str(y?.type) || !days.length || !(min >= 5 && min <= 300)) return [];
    return [{ id: str(y.id, 40) || newId('x'), type: str(y.type, 30), days, start: time(y.start) ?? '', min, level: ([0, 1, 2].includes(y.level) ? y.level : 1) as ExtraLevel }];
  });
  const dates = (a: unknown) => (Array.isArray(a) ? [...new Set(a.map(iso).filter((d): d is string => !!d))] : []);
  const edits: Record<string, EventEdit> = {};
  if (x.edits && typeof x.edits === 'object') for (const [k, ed] of Object.entries(x.edits as Record<string, any>)) {
    if (!/^t:\d{4}-\d{2}-\d{2}$/.test(k) || !ed || typeof ed !== 'object') continue;
    const r: EventEdit = {};
    if (str(ed.name)) r.name = str(ed.name);
    if (iso(ed.start)) r.start = ed.start;
    if (iso(ed.end)) r.end = ed.end;
    if (typeof ed.where === 'string') r.where = str(ed.where, 80);
    if (typeof ed.time === 'string') r.time = str(ed.time, 20);
    const wt = times(ed.weighTimes); if (wt) r.weighTimes = wt;
    edits[k] = r;
  }
  const mine: MyEvent[] = (Array.isArray(x.mine) ? x.mine : []).slice(0, 40).flatMap((y: any): MyEvent[] => {
    const start = iso(y?.start), name = str(y?.name);
    if (!start || !name) return [];
    const end = iso(y.end);
    const wt = times(y.weighTimes);
    return [{ id: /^m:/.test(String(y.id)) ? str(y.id, 40) : newId('m'), name, start, ...(end && end > start ? { end } : {}),
      ...(str(y.where, 80) ? { where: str(y.where, 80) } : {}), ...(str(y.time, 20) ? { time: str(y.time, 20) } : {}), ...(wt ? { weighTimes: wt } : {}) }];
  });
  return { week, days, extras, offAdd: dates(x.offAdd), offDrop: dates(x.offDrop), skip: (Array.isArray(x.skip) ? x.skip : []).filter((k: unknown) => typeof k === 'string' && /^t:/.test(k)), edits, mine };
}

let seq = 0;
export const newId = (p: 'x' | 'm') => `${p}:${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The usual week: the wrestler's, or the team's pattern with no times. Sunday first. */
export const usualWeek = (s: UserSched): PracticeDay[] => s.week ?? WEEK.map(kind => ({ kind }));

/** A team event with the wrestler's changes, plus its id and whether they're wrestling in it. */
export interface EventRow { event: TeamEvent; id: string; mine: boolean; going: boolean; edited: boolean }
export function eventRows(s: UserSched): EventRow[] {
  const team = EVENTS.map((e): EventRow => {
    const id = teamId(e), ed = s.edits[id];
    const event: TeamEvent = { ...e, id };
    if (ed) {
      if (ed.name) event.name = ed.name;
      if (ed.start) event.start = ed.start;
      if (ed.end !== undefined) { if (ed.end && ed.end > event.start) event.end = ed.end; else delete event.end; }
      if (ed.where !== undefined) event.where = ed.where || undefined;
      if (ed.time !== undefined) event.time = ed.time || undefined;
      if (ed.weighTimes) event.weighTimes = ed.weighTimes;
      if (event.end && event.end <= event.start) delete event.end;
    }
    return { event, id, mine: false, going: !s.skip.includes(id), edited: !!ed && Object.keys(ed).length > 0 };
  });
  const mine = s.mine.map((m): EventRow => ({ event: { ...m, mine: true }, id: m.id, mine: true, going: true, edited: false }));
  return [...team, ...mine].sort((a, b) => a.event.start.localeCompare(b.event.start));
}

let current: UserSched = emptySched();
/** Make this the schedule every date's plan follows (App calls it whenever the saved schedule changes). */
export function activate(s: UserSched) { current = s; setActiveSchedule(effective(s)); }
export const activeSched = () => current;

/** What the plan uses: the events they're wrestling in, their usual week, days off and one-off changes. */
export function effective(s: UserSched): Config {
  const week = usualWeek(s).map(d => d.kind);
  const offs = [...DAYS_OFF.filter(d => !s.offDrop.includes(d)), ...s.offAdd];
  const days: Record<string, { kind: WeekKind }> = {};
  for (const [k, d] of Object.entries(s.days)) days[k] = { kind: d.kind };
  return { events: eventRows(s).filter(r => r.going).map(r => r.event), week, offs, days };
}

/** Practice times that day, when the wrestler has set them (null on a rest day or with no times). */
export function practiceOn(date: string, s: UserSched): PracticeDay {
  const wd = parseDate(date)!.getDay();
  const one = s.days[date];
  const usual = usualWeek(s)[wd];
  const off = (s.offAdd.includes(date) || (DAYS_OFF.includes(date) && !s.offDrop.includes(date)));
  if (one) {
    // a one-off change that keeps practice but gives no times uses the usual times
    if (one.kind !== 'break' && !one.start && usual.kind !== 'break') return { ...one, start: usual.start, end: usual.end };
    return one;
  }
  if (off) return { kind: 'break' };
  return usual;
}

/** Extras that happen that day (none when the wrestler skipped them for that day). */
export function extrasOn(date: string, s: UserSched): Extra[] {
  if (s.days[date]?.noExtras) return [];
  const wd = parseDate(date)!.getDay();
  return s.extras.filter(x => x.days.includes(wd));
}

/** About how many calories an extra burns above resting, for this weight: rounded to 10. Extras only add food. */
export function extraKcal(x: Pick<Extra, 'min' | 'level'>, lb: number): number {
  const kg = (lb > 0 ? lb : 128) / 2.2046;
  return Math.round((NET_MET[x.level] * kg * x.min) / 60 / 10) * 10;
}
/** Water to add for an extra: 8 oz for every 30 minutes, rounded to 4 oz. */
export const extraWater = (x: Pick<Extra, 'min'>) => Math.round(((x.min / 30) * 8) / 4) * 4;

/** "15:15" → "3:15 pm" */
export function clock(t?: string): string {
  if (!t || !HM.test(t)) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
/** "15:15", "17:45" → "3:15–5:45 pm" (one am/pm when both share it). */
export function clockRange(a?: string, b?: string): string {
  const x = clock(a), y = clock(b);
  if (!x) return '';
  if (!y) return x;
  return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)}–${y}` : `${x}–${y}`;
}
/** Minutes after midnight. */
export const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMinutes = (n: number) => { const v = ((Math.round(n) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };

/** An event's first-match time for showing: "17:00" → "5:00 pm"; the team's typed times ("5:00 pm") as they are. */
export const eventTime = (t?: string) => (t ? clock(t) || t : '');

/** Each date an event covers. */
export function datesOf(start: string, end?: string): string[] {
  const out: string[] = [];
  const last = end && end > start ? end : start;
  for (let d = start; d <= last && out.length < 7; d = isoDate(addDays(parseDate(d)!, 1))) out.push(d);
  return out;
}

/** A typed time ("5:00 pm", "17:00", "5pm") → "HH:MM", or '' when it isn't one. */
export function toHM(t?: string): string {
  if (!t) return '';
  const s = t.trim().toLowerCase();
  if (HM.test(s)) return s;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/.exec(s);
  if (!m) return '';
  let h = Number(m[1]) % 12;
  if (m[3] === 'pm') h += 12;
  const min = Number(m[2] ?? 0);
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : '';
}
