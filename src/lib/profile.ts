// A teammate's daily targets, worked out from their weight, goal weight and date (or their own custom numbers).
import { RULES, BASE, RANGES } from '../config';
import type { Profile } from '../types';

export type PaceLevel = 'ok' | 'fast' | 'tooFast' | 'past';
export interface Pace {
  direction: 'lose' | 'gain' | 'maintain';
  diff: number;            // lb to go; positive = lose
  days: number;
  lbPerWeek: number;       // what the date asks for
  pctPerWeek: number;      // …as % of body weight
  level: PaceLevel;
  planLbPerWeek: number;   // what the calorie target supports
  planDate: string | null; // when the calorie target gets there (yyyy-mm-dd)
}
export interface Targets {
  kcal: number; P: number; C: number; F: number;
  waterOz: number; split: number;
  maintenance: number; floor: number;
  auto: { kcal: number; P: number; F: number; C: number; waterOz: number };
  clampedKcal: boolean;    // a custom calorie number was under the floor
  filled: 'C' | 'F' | null; // calories were set along with the macros: this one was worked out to fit them
  pace: Pace;
  bigCut: boolean;         // coming down big: protein may only dip about 4 g under the goal
}

const DAY = 864e5;
export const parseDate = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const round50 = (n: number) => Math.round(n / 50) * 50;

export function pace(p: Pick<Profile, 'weight' | 'goalWeight' | 'goalDate'>, today = new Date()): Omit<Pace, 'planLbPerWeek' | 'planDate'> {
  const diff = +(p.weight - p.goalWeight).toFixed(1);
  const goal = parseDate(p.goalDate);
  const days = goal ? Math.round((midnight(goal).getTime() - midnight(today).getTime()) / DAY) : 0;
  const weeks = Math.max(days, 1) / 7;
  const lbPerWeek = Math.abs(diff) / weeks;
  const pctPerWeek = p.weight > 0 ? (lbPerWeek / p.weight) * 100 : 0;
  const direction = Math.abs(diff) < 0.5 ? 'maintain' : diff > 0 ? 'lose' : 'gain';
  let level: PaceLevel = 'ok';
  if (direction !== 'maintain') {
    if (days <= 0) level = 'past';
    else if (direction === 'lose') level = pctPerWeek > RULES.safeLossPct ? 'tooFast' : pctPerWeek > 1 ? 'fast' : 'ok';
    else level = lbPerWeek > 1.5 ? 'tooFast' : lbPerWeek > 0.75 ? 'fast' : 'ok';
  }
  return { direction, diff, days, lbPerWeek, pctPerWeek, level };
}

export function computeTargets(p: Profile, today = new Date()): Targets {
  const w = p.weight > 0 ? p.weight : BASE.weight;
  const pc = pace({ ...p, weight: w }, today);
  const maintenance = Math.round(w * RULES.maintenancePerLb);
  const floor = Math.max(RULES.kcalFloor, Math.round(w * RULES.kcalFloorPerLb));
  let raw = maintenance;
  if (pc.direction === 'lose') raw -= Math.min(pc.lbPerWeek * 500, RULES.maxDeficit);
  if (pc.direction === 'gain') raw += Math.min(pc.lbPerWeek * 500, RULES.maxSurplus);
  const autoKcal = round50(Math.max(raw, floor));

  const given = p.custom || {};
  const clampedKcal = given.kcal != null && given.kcal < floor;
  const kcalIn = given.kcal != null ? Math.max(given.kcal, floor) : autoKcal;
  // a macro set as a % of calories becomes grams of today's calories (grams typed in win over a %)
  const pct = p.customPct || {};
  const fromPct = (k: 'P' | 'C' | 'F') => given[k] ?? (pct[k] != null ? Math.round((kcalIn * pct[k]! / 100) / (k === 'F' ? 9 : 4)) : undefined);
  const c = { ...given, P: fromPct('P'), C: fromPct('C'), F: fromPct('F') };
  const autoP = Math.round((kcalIn * RULES.proteinShare) / 4);
  const P = c.P ?? autoP;
  const autoF = Math.round((kcalIn * RULES.fatShare) / 9);
  let F = c.F ?? autoF;
  let autoC = Math.max(0, Math.round((kcalIn - 4 * P - 9 * F) / 4));
  // rounding can land a few calories under the floor: top up with carbs
  if (4 * P + 4 * autoC + 9 * F < floor) autoC += Math.ceil((floor - (4 * P + 4 * autoC + 9 * F)) / 4);
  let C = c.C ?? autoC;
  // calories you set always win: with every macro set too, carbs fill the gap (fat, if carbs are the one you set)
  let filled: Targets['filled'] = null;
  if (c.C != null && (c.kcal != null || pct.C != null)) {
    const fitC = Math.round((kcalIn - 4 * P - 9 * F) / 4);
    if (c.F != null && fitC >= 0) { if (Math.abs(fitC - C) > 2) filled = 'C'; C = fitC; }
    else {
      const fitF = Math.max(0, Math.round((kcalIn - 4 * P - 4 * C) / 9));
      if (Math.abs(fitF - F) > 1) filled = 'F';
      F = fitF;
      if (4 * P + 4 * C + 9 * F < kcalIn - 20) { C = Math.max(0, Math.round((kcalIn - 4 * P - 9 * F) / 4)); filled = 'C'; }
    }
  }
  const autoWater = Math.floor((w * RULES.waterPerLb) / 4) * 4;
  const kcal = 4 * P + 4 * C + 9 * F;

  // what the calorie target actually supports, and when that reaches the goal
  let planLbPerWeek = 0, planDate: string | null = null;
  if (pc.direction !== 'maintain') {
    planLbPerWeek = Math.abs(maintenance - kcal) / 500;
    const right = pc.direction === 'lose' ? kcal < maintenance : kcal > maintenance;
    if (right && planLbPerWeek > 0.05) planDate = isoDate(addDays(today, Math.ceil((Math.abs(pc.diff) / planLbPerWeek) * 7)));
    if (!right) planLbPerWeek = 0;
  }

  return {
    kcal, P, C, F,
    waterOz: c.waterOz ?? autoWater,
    split: clampSplit(p.carbSplit),
    maintenance, floor, clampedKcal, filled,
    auto: { kcal: autoKcal, P: autoP, F: autoF, C: autoC, waterOz: autoWater },
    pace: { ...pc, planLbPerWeek, planDate },
    bigCut: pc.direction === 'lose' && (pc.diff / w) * 100 >= RANGES.bigCutPct,
  };
}

export const clampSplit = (n: number) =>
  Math.min(RANGES.carbsBefore.high, Math.max(RANGES.carbsBefore.low, Math.round(Number.isFinite(n) ? n : BASE.carbSplit)));

export function emptyProfile(): Profile {
  return {
    favorites: [], avoid: '', taste: 'both', goals: [], goalNote: '',
    weight: 0, goalWeight: 0, goalDate: '',
    custom: {}, customPct: {}, carbSplit: BASE.carbSplit,
    ai: { on: false, adult: false, code: '' },
    leniency: { level: 0, day: 0 },
    reminders: '',
    share: { on: false, name: '', code: '' },
    pantry: { only: false },
  };
}

/** Fills in fields added after a profile was saved. */
export const withDefaults = (p: Profile): Profile => {
  const e = emptyProfile();
  return { ...e, ...p, leniency: { ...e.leniency, ...p.leniency }, share: { ...e.share, ...p.share }, pantry: { ...e.pantry, ...p.pantry }, ai: { ...e.ai, ...p.ai }, custom: p.custom ?? {}, customPct: p.customPct ?? {} };
};

export const GOALS: { id: string; label: string; sub: string }[] = [
  { id: 'make-weight', label: 'Make weight for my class', sub: 'Get down to a weight class the healthy way' },
  { id: 'maintain', label: 'Stay at my weight', sub: 'Hold steady through the season' },
  { id: 'gain', label: 'Gain weight / move up', sub: 'Add muscle and size' },
  { id: 'energy', label: 'More energy at practice', sub: 'No more dragging in the room' },
  { id: 'recover', label: 'Recover faster', sub: 'Less sore between practices' },
  { id: 'strength', label: 'Get stronger', sub: 'Make the weight room count' },
];

export const prettyDate = (s: string | null) => {
  const d = s ? parseDate(s) : null;
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
};
