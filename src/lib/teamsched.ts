// The team schedule a coach saved on the team server. Every wrestler's app fetches it and follows it in place of the
// schedule printed in src/data/schedule.ts; each wrestler's own changes (mysched.ts) still go on top. No server, nothing
// saved, or a bad answer: the printed schedule.
import { AI_PROXY } from '../config';
import { BUILTIN, DAYS_OFF, EVENTS, WEEK, type TeamEvent } from '../data/schedule';
import type { WeekKind } from './schedule';

export interface TeamSched { events: TeamEvent[]; daysOff: string[]; week?: WeekKind[]; at: string }

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const KINDS: WeekKind[] = ['practice', 'lift', 'break'];
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');

/** Keeps only a well-formed schedule (what the server sends, or what was saved on this phone). */
export function cleanTeamSched(x: any): TeamSched | null {
  if (!x || typeof x !== 'object' || !Array.isArray(x.events) || typeof x.at !== 'string') return null;
  const events: TeamEvent[] = x.events.slice(0, 80).flatMap((e: any): TeamEvent[] => {
    const name = text(e?.name, 60);
    if (!name || typeof e.start !== 'string' || !ISO.test(e.start)) return [];
    const ev: TeamEvent = { start: e.start, name, key: typeof e.key === 'string' && /^[A-Za-z0-9-]{1,24}$/.test(e.key) ? e.key : e.start };
    if (typeof e.end === 'string' && ISO.test(e.end) && e.end > e.start) ev.end = e.end;
    const where = text(e.where, 80); if (where) ev.where = where;
    const time = text(e.time, 10); if (time) ev.time = time;
    if (e.home === true) ev.home = true;
    if (Array.isArray(e.vs)) { const vs = e.vs.map((v: unknown) => text(v, 40)).filter(Boolean).slice(0, 6); if (vs.length) ev.vs = vs; }
    const note = text(e.note, 80); if (note) ev.note = note;
    if (Array.isArray(e.weighTimes)) { const w = e.weighTimes.slice(0, 3).map((t: unknown) => (typeof t === 'string' && HHMM.test(t) ? t : '')); if (w.some(Boolean)) ev.weighTimes = w; }
    return [ev];
  }).sort((a: TeamEvent, b: TeamEvent) => a.start.localeCompare(b.start));
  const daysOff = Array.isArray(x.daysOff) ? [...new Set<string>(x.daysOff.filter((d: unknown) => typeof d === 'string' && ISO.test(d)))].sort().slice(0, 60) : [];
  const week = Array.isArray(x.week) && x.week.length === 7 && x.week.every((k: unknown) => KINDS.includes(k as WeekKind)) ? x.week as WeekKind[] : undefined;
  return { events, daysOff, ...(week ? { week } : {}), at: x.at };
}

let applied = '';
/** Makes the whole app follow this schedule (null: the printed one). Call before activate() so wrestlers' changes go on top. */
export function applyTeamSched(t: TeamSched | null) {
  const sig = t ? JSON.stringify(t) : '';
  if (sig === applied) return;
  applied = sig;
  const src = t ?? { events: BUILTIN.events, daysOff: BUILTIN.daysOff, week: BUILTIN.week };
  EVENTS.splice(0, EVENTS.length, ...src.events.map(e => ({ ...e })));
  DAYS_OFF.splice(0, DAYS_OFF.length, ...src.daysOff);
  WEEK.splice(0, WEEK.length, ...(src.week ?? BUILTIN.week));
}

/** What a coach edits: the schedule now in use (the saved one, or the printed one). */
export function currentTeamSched(): { events: TeamEvent[]; daysOff: string[]; week: WeekKind[] } {
  return { events: EVENTS.map(e => ({ ...e, key: e.key ?? e.start })), daysOff: [...DAYS_OFF], week: [...WEEK] };
}

async function call(path: string, body: unknown) {
  if (!AI_PROXY) throw new Error('No team server.');
  const r = await fetch(`${AI_PROXY}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The team server answered ${r.status}.`);
  return j;
}

/** The coach's schedule from the team server: a schedule, null (none saved: use the printed one), or undefined (couldn't tell). */
export async function fetchTeamSched(): Promise<TeamSched | null | undefined> {
  try {
    const j = await call('/schedule', {});
    return j.schedule ? cleanTeamSched({ ...j.schedule, at: j.updated ?? '' }) ?? undefined : null;
  } catch { return undefined; }   // offline or an older server: keep what this phone has
}

/** The coach saves the schedule for the whole team (null: back to the printed one). */
export async function saveTeamSched(coach: string, s: Omit<TeamSched, 'at'> | null): Promise<TeamSched | null> {
  const j = await call('/coach/schedule', { coach, schedule: s });
  return j.schedule ? cleanTeamSched({ ...j.schedule, at: j.updated ?? new Date().toISOString() }) : null;
}
