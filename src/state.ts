// App state: the profile, each date's planned and eaten meals, logged foods, water and shown options, and the
// wrestler's own schedule. Saved to localStorage.
import { cleanTeamSched, type TeamSched } from './lib/teamsched';
import { useEffect, useReducer } from 'react';
import { load, save, clear } from './lib/storage';
import { prefSignature } from './lib/prefs';
import { addDays, isoDate, withDefaults } from './lib/profile';
import type { AiOption, Label, LoggedFood, PantryItem, Profile } from './types';
import { isCategory, mergeItems } from './lib/pantry';
import { emptySched, readSched, type UserSched } from './lib/mysched';

export interface DayState {
  sel: Record<string, string>;      // slot → option key: planned, and eaten once `ate` says so
  ate: Record<string, boolean>;     // slot → the wrestler tapped "Ate this"
  foods: Record<string, LoggedFood[]>;   // slot → other foods they logged there
  water: number;                    // oz
  shown: Record<string, string[]>;  // slot → option keys on screen
  off: Record<string, number>;      // slot → where built-in recycling is in the list
  aiSeeded?: boolean;               // Gemini has built this day's first options
  mmWater?: number;                 // oz of `water` that came from Munchmark (replaced on each pick-up)
}
/** The Munchmark link: the code both apps share, when Munchmark last sent something, and its foods removed here. */
export interface MunchLink { code: string; at?: string; skip: string[] }
export type Theme = 'auto' | 'light' | 'dark';
export interface AppState {
  v: 1;
  profile: Profile | null;
  days: Record<string, DayState>;   // yyyy-mm-dd → that day
  ai: Record<string, AiOption>;
  mine: Record<string, AiOption>;   // the teammate's own meals, usable at any meal
  weights: Record<string, number>;  // yyyy-mm-dd → lb, as logged
  flex: Record<string, string>;     // week's Sunday → the day the flex day was moved to
  device: string;                   // random id, only used to keep this phone's log apart on the coach's list
  pantry: PantryItem[];             // what's at home (optional)
  season: Record<string, string>;   // meal option key → chosen seasoning id
  theme: Theme;
  prefSig: string;
  sched: UserSched;                 // their usual week, practice times, extras, days off and event changes
  recent: LoggedFood[];             // foods logged lately, newest first, for quick re-logging
  favorites: LoggedFood[];          // foods starred for quick logging, newest first
  seen: Record<string, boolean>;    // one-time tips already shown
  done: string[];                   // dates that counted toward the streak
  streakOn: boolean;
  munch: MunchLink | null;
  team: TeamSched | null;           // the team schedule the coach saved on the team server (null: the printed one)
  greetedOn: string;                // the day the opening reminders were last shown ('' = never): once a day
}

const emptyDay = (): DayState => ({ sel: {}, ate: {}, foods: {}, water: 0, shown: {}, off: {} });
const newDevice = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
const initial = (): AppState => ({ v: 1, profile: null, days: {}, ai: {}, mine: {}, weights: {}, flex: {}, device: newDevice(), pantry: [], season: {}, theme: 'auto', prefSig: '',
  sched: emptySched(), recent: [], favorites: [], seen: {}, done: [], streakOn: true, munch: null, team: null, greetedOn: '' });
const okItem = (x: unknown): x is PantryItem => !!x && typeof x === 'object' && typeof (x as PantryItem).id === 'string'
  && typeof (x as PantryItem).name === 'string' && isCategory((x as PantryItem).category);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const okFood = (x: unknown): x is LoggedFood => !!x && typeof x === 'object' && typeof (x as LoggedFood).id === 'string' && typeof (x as LoggedFood).name === 'string';
const cleanFood = (f: LoggedFood): LoggedFood => ({ ...f, P: num(f.P), C: num(f.C), F: num(f.F), kcal: num(f.kcal), amount: typeof f.amount === 'string' ? f.amount : '' });

/** A saved day, filled in. Older saves had no "Ate this": a meal picked on a day that has passed counts as eaten, as it did then. */
export function readDay(d: Partial<DayState> & Record<string, unknown>, date: string, today: string): DayState {
  const sel = d.sel && typeof d.sel === 'object' ? d.sel : {};
  const ate = d.ate && typeof d.ate === 'object' ? d.ate
    : date <= today ? Object.fromEntries(Object.keys(sel).map(k => [k, true])) : {};
  const foods = d.foods && typeof d.foods === 'object'
    ? Object.fromEntries(Object.entries(d.foods).map(([k, v]) => [k, Array.isArray(v) ? v.filter(okFood).map(cleanFood) : []]))
    : {};
  return { ...emptyDay(), ...d, sel, ate, foods } as DayState;
}

function restore(): AppState {
  const s = load<AppState>();
  if (!s || s.v !== 1 || typeof s !== 'object') return initial();
  const { tab: _old, ...rest } = s as AppState & { tab?: string };   // older saves kept a day-type tab
  const today = isoDate(new Date());
  return {
    ...initial(), ...rest,
    // older saves kept picks per day type; now they're per date
    days: s.days && typeof s.days === 'object' ? Object.fromEntries(Object.entries(s.days).filter(([k]) => ISO.test(k)).map(([k, d]) => [k, readDay(d as never, k, today)])) : {},
    sched: readSched(s.sched),
    recent: Array.isArray(s.recent) ? s.recent.filter(okFood).map(cleanFood).slice(0, 40) : [],
    favorites: Array.isArray(s.favorites) ? s.favorites.filter(okFood).map(cleanFood).slice(0, 100) : [],
    seen: s.seen && typeof s.seen === 'object' ? s.seen : {},
    done: Array.isArray(s.done) ? s.done.filter(d => typeof d === 'string' && ISO.test(d)) : [],
    streakOn: s.streakOn !== false,
    team: cleanTeamSched(s.team),
    greetedOn: typeof s.greetedOn === 'string' && ISO.test(s.greetedOn) ? s.greetedOn : '',
    munch: s.munch && typeof s.munch === 'object' && typeof s.munch.code === 'string'
      ? { code: s.munch.code, ...(typeof s.munch.at === 'string' ? { at: s.munch.at } : {}), skip: Array.isArray(s.munch.skip) ? s.munch.skip.filter(x => typeof x === 'string').slice(-200) : [] }
      : null,
    ai: s.ai && typeof s.ai === 'object' ? s.ai : {},
    mine: s.mine && typeof s.mine === 'object' ? s.mine : {},
    weights: s.weights && typeof s.weights === 'object' ? s.weights : {},
    flex: s.flex && typeof s.flex === 'object' ? s.flex : {},
    device: typeof s.device === 'string' && /^[a-f0-9]{24}$/.test(s.device) ? s.device : newDevice(),
    pantry: Array.isArray(s.pantry) ? s.pantry.filter(okItem) : [],
    season: s.season && typeof s.season === 'object' ? Object.fromEntries(Object.entries(s.season).filter(([, v]) => typeof v === 'string')) : {},
    profile: s.profile ? withDefaults(s.profile) : null,
  };
}

export type Action =
  | { type: 'profile'; profile: Profile }
  | { type: 'plan'; day: string; slot: string; key: string }          // plan this option (tap again to un-plan)
  | { type: 'ate'; day: string; slot: string; key?: string; on?: boolean }   // mark the meal eaten (with this option)
  | { type: 'logFood'; day: string; slot: string; food: LoggedFood }
  | { type: 'unlogFood'; day: string; slot: string; id: string }
  | { type: 'editFood'; day: string; slot: string; food: LoggedFood }                 // same id, new amount and numbers
  | { type: 'moveFood'; day: string; from: string; to: string; id: string }           // to another meal of that day
  | { type: 'splitMeal'; day: string; slot: string; foods: LoggedFood[] }             // an eaten planned meal becomes its foods
  | { type: 'fav'; food: LoggedFood }                                                  // star it, or unstar it
  | { type: 'munchLink'; code: string | null }
  | { type: 'munchSync'; at: string; days: Record<string, { foods: Record<string, LoggedFood[]>; water: number }> }
  | { type: 'sched'; sched: UserSched }
  | { type: 'seen'; key: string }
  | { type: 'greeted'; day: string }
  | { type: 'team'; team: TeamSched | null }
  | { type: 'done'; day: string; on: boolean }
  | { type: 'streakOn'; on: boolean }
  | { type: 'shown'; day: string; slots: Record<string, { keys: string[]; off?: number }>; add?: AiOption[] }
  | { type: 'water'; day: string; delta: number }
  | { type: 'mine'; meal: AiOption; day?: string; slot?: string; keys?: string[]; ate?: boolean }
  | { type: 'unmine'; key: string }
  | { type: 'seeded'; day: string }
  | { type: 'weight'; day: string; lb: number | null }
  | { type: 'flex'; week: string; day: string }
  | { type: 'pantryAdd'; items: PantryItem[] }
  | { type: 'pantryRemove'; id: string }
  | { type: 'pantryLabel'; id: string; serving: string; label: Label | null }
  | { type: 'pantryClear' }
  | { type: 'pantryOut'; id: string; out: boolean }
  | { type: 'resetDay'; day: string }
  | { type: 'theme'; theme: Theme }
  | { type: 'season'; key: string; id: string }
  | { type: 'resetAll' };

const day = (s: AppState, id: string) => s.days[id] ?? emptyDay();
/** Show fresh options everywhere (picks stay): after food answers change, or the pantry changes while meals use only the pantry. */
const freshOptions = (s: AppState): AppState => ({
  ...s, days: Object.fromEntries(Object.entries(s.days).map(([k, d]) => [k, { ...d, shown: {}, off: {}, aiSeeded: false }])),
});
const withPantry = (s: AppState, pantry: PantryItem[]): AppState => (s.profile?.pantry.only ? freshOptions({ ...s, pantry }) : { ...s, pantry });
const withDay = (s: AppState, id: string, d: DayState): AppState => ({ ...s, days: { ...s.days, [id]: d } });

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'profile': {
      const sig = prefSignature(a.profile);
      if (sig === s.prefSig) return { ...s, profile: a.profile };
      // food answers changed: show fresh best fits everywhere (picks stay)
      return freshOptions({ ...s, profile: a.profile, prefSig: sig });
    }
    case 'plan': {
      const d = day(s, a.day);
      const sel = { ...d.sel }, ate = { ...d.ate };
      if (sel[a.slot] === a.key && !ate[a.slot]) delete sel[a.slot]; else sel[a.slot] = a.key;
      delete ate[a.slot];
      return withDay(s, a.day, { ...d, sel, ate });
    }
    case 'ate': {
      const d = day(s, a.day);
      const sel = { ...d.sel }, ate = { ...d.ate };
      if (a.key) sel[a.slot] = a.key;
      if (!sel[a.slot]) return s;
      const on = a.on ?? !(ate[a.slot] && (!a.key || d.sel[a.slot] === a.key));
      if (on) ate[a.slot] = true; else delete ate[a.slot];
      return withDay(s, a.day, { ...d, sel, ate });
    }
    case 'logFood': {
      const d = day(s, a.day);
      const foods = { ...d.foods, [a.slot]: [...(d.foods[a.slot] ?? []), a.food] };
      const recent = [a.food, ...s.recent.filter(f => f.name.toLowerCase() !== a.food.name.toLowerCase() || f.amount !== a.food.amount)].slice(0, 40);
      return withDay({ ...s, recent }, a.day, { ...d, foods });
    }
    case 'unlogFood': {
      const d = day(s, a.day);
      const foods = { ...d.foods, [a.slot]: (d.foods[a.slot] ?? []).filter(f => f.id !== a.id) };
      // a food from Munchmark removed here stays removed, even when Munchmark sends the day again
      const munch = s.munch && a.id.startsWith('mm:') ? { ...s.munch, skip: [...s.munch.skip.filter(x => x !== a.id), a.id].slice(-200) } : s.munch;
      return withDay({ ...s, munch }, a.day, { ...d, foods });
    }
    case 'editFood': {
      const d = day(s, a.day);
      const list = d.foods[a.slot] ?? [];
      if (!list.some(f => f.id === a.food.id)) return s;
      return withDay(s, a.day, { ...d, foods: { ...d.foods, [a.slot]: list.map(f => (f.id === a.food.id ? a.food : f)) } });
    }
    case 'moveFood': {
      const d = day(s, a.day);
      const f = (d.foods[a.from] ?? []).find(x => x.id === a.id);
      if (!f || a.from === a.to) return s;
      return withDay(s, a.day, { ...d, foods: { ...d.foods, [a.from]: d.foods[a.from].filter(x => x.id !== a.id), [a.to]: [...(d.foods[a.to] ?? []), f] } });
    }
    case 'splitMeal': {
      const d = day(s, a.day);
      if (!d.ate[a.slot] || !a.foods.length) return s;
      const sel = { ...d.sel }, ate = { ...d.ate };
      delete sel[a.slot]; delete ate[a.slot];
      return withDay(s, a.day, { ...d, sel, ate, foods: { ...d.foods, [a.slot]: [...a.foods, ...(d.foods[a.slot] ?? [])] } });
    }
    case 'fav': {
      const same = (f: LoggedFood) => f.name.toLowerCase() === a.food.name.toLowerCase() && f.amount === a.food.amount;
      return { ...s, favorites: s.favorites.some(same) ? s.favorites.filter(f => !same(f)) : [a.food, ...s.favorites].slice(0, 100) };
    }
    case 'munchLink': return { ...s, munch: a.code ? { code: a.code, skip: [] } : null };
    case 'munchSync': {
      if (!s.munch) return s;
      const days = { ...s.days };
      for (const [date, m] of Object.entries(a.days)) {
        const has = Object.values(m.foods).some(f => f.length) || m.water > 0;
        if (!days[date] && !has) continue;
        const d = days[date] ?? emptyDay();
        const foods: Record<string, LoggedFood[]> = {};
        for (const [slot, list] of Object.entries(d.foods)) foods[slot] = list.filter(f => f.src !== 'munchmark');
        for (const [slot, list] of Object.entries(m.foods)) foods[slot] = [...(foods[slot] ?? []), ...list];
        const water = Math.max(0, Math.min(400, d.water - (d.mmWater ?? 0) + m.water));
        days[date] = { ...d, foods, water, mmWater: m.water };
      }
      return { ...s, days, munch: { ...s.munch, at: a.at } };
    }
    case 'sched': return { ...s, sched: a.sched };
    case 'team': return JSON.stringify(s.team) === JSON.stringify(a.team) ? s : { ...s, team: a.team };
    case 'greeted': return s.greetedOn === a.day ? s : { ...s, greetedOn: a.day };
    case 'seen': return s.seen[a.key] ? s : { ...s, seen: { ...s.seen, [a.key]: true } };
    case 'done': {
      const has = s.done.includes(a.day);
      if (has === a.on) return s;
      return { ...s, done: a.on ? [...s.done, a.day].sort() : s.done.filter(d => d !== a.day) };
    }
    case 'streakOn': return { ...s, streakOn: a.on };
    case 'shown': {
      const d = day(s, a.day);
      const shown = { ...d.shown }, off = { ...d.off };
      for (const [slot, v] of Object.entries(a.slots)) { shown[slot] = v.keys; if (v.off != null) off[slot] = v.off; }
      const ai = a.add?.length ? { ...s.ai, ...Object.fromEntries(a.add.map(o => [o.key, o])) } : s.ai;
      return withDay({ ...s, ai }, a.day, { ...d, shown, off });
    }
    case 'water': {
      const d = day(s, a.day);
      return withDay(s, a.day, { ...d, water: Math.max(0, Math.min(400, d.water + a.delta)) });
    }
    case 'resetDay': {
      const d = day(s, a.day);
      return withDay(s, a.day, { ...d, sel: {}, ate: {}, foods: {}, water: 0, mmWater: 0 });
    }
    case 'mine': {
      const next = { ...s, mine: { ...s.mine, [a.meal.key]: a.meal } };
      if (!a.day || !a.slot) return next;
      // put it first on that meal and plan it (or mark it eaten, when it was logged as eaten)
      const d = day(next, a.day);
      const keys = [a.meal.key, ...(a.keys ?? d.shown[a.slot] ?? []).filter(k => k !== a.meal.key)];
      const ate = { ...d.ate };
      if (a.ate) ate[a.slot] = true; else delete ate[a.slot];
      return withDay(next, a.day, { ...d, shown: { ...d.shown, [a.slot]: keys }, sel: { ...d.sel, [a.slot]: a.meal.key }, ate });
    }
    case 'unmine': {
      const mine = { ...s.mine }; delete mine[a.key];
      const days = Object.fromEntries(Object.entries(s.days).map(([k, d]) => [k, {
        ...d,
        sel: Object.fromEntries(Object.entries(d.sel).filter(([, v]) => v !== a.key)),
        ate: Object.fromEntries(Object.entries(d.ate).filter(([sl]) => d.sel[sl] !== a.key)),
        shown: Object.fromEntries(Object.entries(d.shown).map(([sl, ks]) => [sl, ks.filter(x => x !== a.key)])),
      }]));
      return { ...s, mine, days };
    }
    case 'seeded': return withDay(s, a.day, { ...day(s, a.day), aiSeeded: true });
    case 'weight': {
      const weights = { ...s.weights };
      if (a.lb == null) delete weights[a.day]; else weights[a.day] = Math.round(a.lb * 10) / 10;
      return { ...s, weights };
    }
    case 'flex': return { ...s, flex: { ...s.flex, [a.week]: a.day } };
    case 'pantryAdd': return withPantry(s, mergeItems(s.pantry, a.items));
    case 'pantryRemove': return withPantry(s, s.pantry.filter(x => x.id !== a.id));
    case 'pantryClear': return withPantry(s, []);
    case 'pantryOut': return withPantry(s, s.pantry.map(x => (x.id === a.id ? (a.out ? { ...x, out: true } : (({ out: _o, ...rest }) => rest)(x)) : x)));
    case 'pantryLabel': return { ...s, pantry: s.pantry.map(x => {
      if (x.id !== a.id) return x;
      const { label: _l, serving: _s, ...rest } = x;
      return { ...rest, ...(a.serving ? { serving: a.serving } : {}), ...(a.label ? { label: a.label } : {}) };
    }) };
    case 'theme': return { ...s, theme: a.theme };
    case 'season': {
      const season = { ...s.season };
      if (a.id) season[a.key] = a.id; else delete season[a.key];
      return { ...s, season };
    }
    case 'resetAll': return { ...initial(), theme: s.theme, team: s.team };
  }
}

/** Drops days more than two weeks back and AI options no day shows or has picked, so storage stays small. */
export function prune(s: AppState, today = new Date()): AppState {
  const cut = isoDate(addDays(today, -14));
  const old = Object.keys(s.days).filter(k => k < cut);
  if (old.length) s = { ...s, days: Object.fromEntries(Object.entries(s.days).filter(([k]) => k >= cut)) };
  const wcut = isoDate(addDays(today, -180)), fcut = isoDate(addDays(today, -21));
  if (Object.keys(s.weights).some(k => k < wcut)) s = { ...s, weights: Object.fromEntries(Object.entries(s.weights).filter(([k]) => k >= wcut)) };
  if (Object.keys(s.flex).some(k => k < fcut)) s = { ...s, flex: Object.fromEntries(Object.entries(s.flex).filter(([k]) => k >= fcut)) };
  const ycut = isoDate(addDays(today, -400));
  if (s.done.some(k => k < ycut)) s = { ...s, done: s.done.filter(k => k >= ycut) };
  // one-off schedule changes for days long gone
  const scut = isoDate(addDays(today, -30));
  if (Object.keys(s.sched.days).some(k => k < scut)) s = { ...s, sched: { ...s.sched, days: Object.fromEntries(Object.entries(s.sched.days).filter(([k]) => k >= scut)) } };
  const used = new Set<string>();
  for (const d of Object.values(s.days)) {
    Object.values(d.sel).forEach(k => used.add(k));
    Object.values(d.shown).forEach(ks => ks.forEach(k => used.add(k)));
  }
  const ai = Object.fromEntries(Object.entries(s.ai).filter(([k]) => used.has(k)));
  return Object.keys(ai).length === Object.keys(s.ai).length ? s : { ...s, ai };
}

export function useAppState() {
  const [state, dispatch] = useReducer(reducer, undefined, restore);
  useEffect(() => {
    if (state.profile) save(prune(state)); else clear();
  }, [state]);
  useEffect(() => {
    const r = document.documentElement;
    if (state.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', state.theme);
    const dark = state.theme === 'dark' || (state.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101412' : '#FFFFFF');
  }, [state.theme]);
  return [state, dispatch] as const;
}

export const dayState = (s: AppState, id: string) => day(s, id);
