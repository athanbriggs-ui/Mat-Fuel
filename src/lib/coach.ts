// The coach view's reading of each shared log: where each wrestler stands and what to look at.
// Flags are hints from what wrestlers logged in the app, not measurements.
import { RULES } from '../config';
import type { CoachRow, Shared, SharedDay } from './share';
import { daysBetween } from './schedule';
import { weekChange } from './weights';

export interface Flag { level: 'warn' | 'info'; text: string }
export interface Review {
  id: string; name: string; updated: string;
  data: Shared;
  weight: number; weighedOn: string | null;
  toGo: number;                          // lb, positive = still to lose
  change: ReturnType<typeof weekChange>;
  lastDay: SharedDay | null;
  lastLogged: string | null;
  flags: Flag[];
}

const n = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const s = (v: unknown, max = 120) => (typeof v === 'string' ? v.slice(0, max) : '');
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Reads a shared log defensively: it came from a phone, so anything could be missing. */
export function readShared(d: unknown): Shared | null {
  if (!d || typeof d !== 'object') return null;
  const x = d as Record<string, any>;
  const t = x.targets || {};
  const days = (Array.isArray(x.days) ? x.days : []).filter((y: any) => y && ISO.test(String(y.date))).slice(-31).map((y: any): SharedDay => ({
    date: y.date, kind: s(y.kind, 10) as SharedDay['kind'], event: s(y.event) || undefined, flex: y.flex === 'flex' || y.flex === 'cut' ? y.flex : undefined,
    plan: { kcal: n(y.plan?.kcal), P: n(y.plan?.P), C: n(y.plan?.C), F: n(y.plan?.F) },
    ate: { kcal: n(y.ate?.kcal), P: n(y.ate?.P), C: n(y.ate?.C), F: n(y.ate?.F) },
    meals: (Array.isArray(y.meals) ? y.meals : []).slice(0, 8).map((m: unknown) => s(m, 90)).filter(Boolean),
    of: n(y.of), water: n(y.water), waterTarget: n(y.waterTarget),
  }));
  const weights: Record<string, number> = {};
  if (x.weights && typeof x.weights === 'object') for (const [k, v] of Object.entries(x.weights)) if (ISO.test(k) && n(v) > 0) weights[k] = n(v);
  return {
    v: 1, weight: n(x.weight), goalWeight: n(x.goalWeight), goalDate: ISO.test(String(x.goalDate)) ? x.goalDate : '', goalEvent: s(x.goalEvent) || undefined,
    goals: (Array.isArray(x.goals) ? x.goals : []).map((g: unknown) => s(g, 60)).filter(Boolean).slice(0, 8),
    leniency: n(x.leniency),
    targets: {
      kcal: n(t.kcal), P: n(t.P), C: n(t.C), F: n(t.F), waterOz: n(t.waterOz), floor: n(t.floor), bigCut: !!t.bigCut,
      pace: { direction: s(t.pace?.direction, 10), level: s(t.pace?.level, 10), lbPerWeek: n(t.pace?.lbPerWeek), pctPerWeek: n(t.pace?.pctPerWeek), diff: n(t.pace?.diff) },
    },
    weights, days,
  };
}

export function review(row: CoachRow, today: string): Review | null {
  const data = readShared(row.data);
  if (!data) return null;
  const wDays = Object.keys(data.weights).sort();
  const weighedOn = wDays.at(-1) ?? null;
  const weight = weighedOn ? data.weights[weighedOn] : data.weight;
  const change = weekChange(data.weights);
  const past = data.days.filter(d => d.date < today && daysBetween(d.date, today) <= 7);
  const logged = past.filter(d => d.meals.length);
  const lastDay = [...data.days].reverse().find(d => d.meals.length || d.water) ?? null;
  const lastLogged = [lastDay?.date, weighedOn].filter((x): x is string => !!x).sort().at(-1) ?? null;
  const flags: Flag[] = [];

  if (change && change.lb < 0 && -change.pctPerWeek > RULES.safeLossPct)
    flags.push({ level: 'warn', text: `Losing ${-change.perWeek} lb a week (${-change.pctPerWeek}% of body weight)` });
  if (data.targets.pace.level === 'tooFast') flags.push({ level: 'warn', text: `Goal asks for more than ${RULES.safeLossPct}% a week` });
  if (data.targets.pace.level === 'past') flags.push({ level: 'info', text: 'Goal date has passed' });
  const low = logged.filter(d => d.plan.kcal > 0 && d.ate.kcal < d.plan.kcal * 0.75);
  if (low.length >= 2) flags.push({ level: 'warn', text: `Logged under 75% of plan calories on ${low.length} of the last 7 days` });
  const dry = past.filter(d => d.waterTarget > 0 && (d.water || d.meals.length) && d.water < d.waterTarget * 0.5);
  if (dry.length >= 2) flags.push({ level: 'warn', text: `Logged under half their water on ${dry.length} of the last 7 days` });
  if (!lastLogged) flags.push({ level: 'info', text: 'Nothing logged yet' });
  else if (daysBetween(lastLogged, today) >= 3) flags.push({ level: 'info', text: `Nothing logged in ${daysBetween(lastLogged, today)} days` });

  return {
    id: row.id, name: s(row.name, 40) || 'No name', updated: s(row.updated, 40), data,
    weight, weighedOn, toGo: Math.round((weight - data.goalWeight) * 10) / 10,
    change, lastDay, lastLogged, flags,
  };
}

export const sortReviews = (rs: Review[]) => [...rs].sort((a, b) =>
  b.flags.filter(f => f.level === 'warn').length - a.flags.filter(f => f.level === 'warn').length || a.name.localeCompare(b.name));

const csvCell = (v: unknown) => {
  const t = String(v ?? '');
  // keep spreadsheet apps from running a cell as a formula
  const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d/.test(t) ? `'${t}` : t;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** One row per wrestler and day: the day's plan and log, and that day's weigh-in. */
export function toCsv(rs: Review[]) {
  const head = ['name', 'date', 'day', 'event', 'weight_lb', 'plan_kcal', 'logged_kcal', 'plan_protein_g', 'logged_protein_g', 'water_oz', 'water_target_oz', 'meals'];
  const lines = [head.join(',')];
  for (const r of rs) {
    const dates = [...new Set([...Object.keys(r.data.weights), ...r.data.days.map(d => d.date)])].sort();
    for (const date of dates) {
      const d = r.data.days.find(x => x.date === date);
      lines.push([r.name, date, d?.kind ?? '', d?.event ?? '', r.data.weights[date] ?? '', d?.plan.kcal ?? '', d?.ate.kcal ?? '', d?.plan.P ?? '', d?.ate.P ?? '',
        d?.water ?? '', d?.waterTarget ?? '', d?.meals.join(' | ') ?? ''].map(csvCell).join(','));
    }
  }
  return lines.join('\n') + '\n';
}
