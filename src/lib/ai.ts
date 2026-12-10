// Talks to the team's AI server (worker/meal-ai.js). The Gemini key lives there, never in the app.
import { AI_PROXY, saltLimit } from '../config';
import { aiMisfit } from './guard';
import type { AiOption, DayType, Detail, Label, PantryCategory, PantryItem, Profile } from '../types';
import { pantryForAi } from './pantry';
import { GOALS } from './profile';
import { textAvoided } from './prefs';
import type { ScaledSlot } from './scale';
import type { FoundFood } from './logfood';

export const aiAvailable = () => !!AI_PROXY;
export const aiOn = (p: Profile | null) => !!(AI_PROXY && p && p.ai.on && p.ai.adult);

export class AiError extends Error {
  constructor(public kind: 'code' | 'rate' | 'offline' | 'server', message: string, public detail = '') { super(message); }
}

async function post(path: string, body: unknown, timeoutMs = 50e3) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  let r: Response;
  try {
    r = await fetch(`${AI_PROXY}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
  } catch {
    throw new AiError('offline', navigator.onLine === false ? 'You’re offline, so here are built-in options.' : 'Couldn’t reach the team server.');
  } finally { clearTimeout(t); }
  let j: any = null;
  try { j = await r.json(); } catch { /* not JSON */ }
  if (r.ok) return j;
  const msg = (j && j.error) || 'The team server had a problem.';
  throw new AiError(r.status === 401 ? 'code' : r.status === 429 ? 'rate' : 'server', msg, j && typeof j.detail === 'string' ? j.detail.slice(0, 240) : '');
}

/** Checks the code and, with test, makes one tiny real Gemini request (so a broken key or model shows now). */
export async function checkCode(code: string, test = true) {
  const j = await post('/check', { code: code.trim(), ...(test ? { test: true } : {}) }, 55e3);
  if (j && j.ready === false) throw new AiError('server', 'The team server has no Gemini key yet, so AI ideas can’t turn on.');
}

let seq = 0;
const newKey = () => `ai:${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export interface AiAsk { slot: ScaledSlot; count: number; skip: string[]; fiberMax?: number | null }

/** New options for one or more meals of a day, as many as Gemini got right (may be fewer than asked). */
export async function fetchOptions(profile: Profile, day: DayType, asks: AiAsk[], pantry: PantryItem[] = []): Promise<Record<string, AiOption[]>> {
  const goalLabels = profile.goals.map(id => GOALS.find(g => g.id === id)?.label || id);
  const pace = profile.weight && profile.goalWeight ? `${profile.weight} lb now, aiming for ${profile.goalWeight} lb by ${profile.goalDate}` : '';
  // a few meals per request, all at once: one big answer for a whole day is slow enough to time out
  const ask = (part: AiAsk[]) => post('/options', {
    code: profile.ai.code.trim(),
    profile: { favorites: profile.favorites, avoid: profile.avoid, taste: profile.taste, goals: goalLabels, goalNote: [profile.goalNote, pace].filter(Boolean).join('. ') },
    day: { id: day.id, title: day.title, ...(saltLimit(day.id, profile.saltCut) != null ? { saltCut: profile.saltCut, sodiumMg: saltLimit(day.id, profile.saltCut) } : {}) },
    ...(pantry.length ? { pantry: { only: profile.pantry.only, items: pantryForAi(pantry) } } : {}),
    slots: part.map(a => ({
      id: a.slot.id, label: a.slot.label, time: a.slot.time, phase: a.slot.phase, light: !!a.slot.light, count: a.count, skip: a.skip.slice(0, 12),
      ...(a.fiberMax != null ? { fiberMax: a.fiberMax } : {}),
      target: { P: Math.round(a.slot.target.P), C: Math.round(a.slot.target.C), F: Math.round(a.slot.target.F) },
    })),
  }, 90e3);
  const parts: AiAsk[][] = [];
  for (let i = 0; i < asks.length; i += 2) parts.push(asks.slice(i, i + 2));
  const res = await Promise.allSettled(parts.map(ask));
  if (res.every(r => r.status === 'rejected')) throw (res[0] as PromiseRejectedResult).reason;
  const j = { meals: Object.assign({}, ...res.map(r => (r.status === 'fulfilled' && r.value && r.value.meals) || {})) };
  const out: Record<string, AiOption[]> = {};
  for (const a of asks) {
    const got = (j && j.meals && Array.isArray(j.meals[a.slot.id]) ? j.meals[a.slot.id] : []) as Omit<AiOption, 'key'>[];
    out[a.slot.id] = got
      .filter(o => o && typeof o.name === 'string' && Array.isArray(o.lines) && !textAvoided([o.name, ...o.lines].join(' '), profile.avoid))
      .map(o => ({ key: newKey(), name: o.name, lines: o.lines.map(String), P: +o.P || 0, C: +o.C || 0, F: +o.F || 0, why: String(o.why || ''), taste: o.taste,
        ...(+(o.grams ?? 0) > 0 ? { grams: Math.round(+(o.grams ?? 0)) } : {}), ...extrasOf(o), ...(o.pantry ? { pantry: true } : {}) }))
      // the same rules the server applies, checked again here: an older server, or a bad answer, never breaks the plan
      .filter(o => !aiMisfit(o, a.slot, !!a.slot.light || day.id === 't1' || (day.id === 'dual' && (a.slot.id === 'brk' || a.slot.id === 'lun')), a.fiberMax ?? null));
  }
  return out;
}

export interface Estimate { name: string; lines: string[]; P: number; C: number; F: number; grams?: number; fiber?: number; Na?: number; detail?: Detail[] }
/** Fiber, sodium and the per-ingredient numbers the server sent, checked. */
function extrasOf(o: { fiber?: unknown; Na?: unknown; detail?: unknown }): Pick<AiOption, 'fiber' | 'Na' | 'detail'> {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  const fiber = n(o.fiber), Na = n(o.Na);
  const detail = Array.isArray(o.detail) ? o.detail.slice(0, 20).filter(d => d && typeof d.line === 'string').map((d): Detail => ({
    line: String(d.line).slice(0, 110), P: n(d.P) ?? 0, C: n(d.C) ?? 0, F: n(d.F) ?? 0, ...(n(d.fiber) != null ? { fiber: n(d.fiber) } : {}), ...(n(d.Na) != null ? { Na: n(d.Na) } : {}),
  })) : undefined;
  return { ...(fiber != null ? { fiber } : {}), ...(Na != null ? { Na } : {}), ...(detail && detail.length ? { detail } : {}) };
}
/** Gemini counts a meal the teammate typed ("2 eggs, toast with jam, a banana"). */
export async function estimateMeal(profile: Profile, text: string, name: string): Promise<Estimate> {
  const j = await post('/estimate', { code: profile.ai.code.trim(), text, name }, 40e3);
  const m = j && j.meal;
  if (!m || !Array.isArray(m.lines)) throw new AiError('server', 'Gemini couldn’t count that meal.');
  return { name: String(m.name || name || 'My meal'), lines: m.lines.map(String), P: +m.P || 0, C: +m.C || 0, F: +m.F || 0, ...(+m.grams > 0 ? { grams: Math.round(+m.grams) } : {}), ...extrasOf(m) };
}

export interface PantryGuess { name: string; category: PantryCategory; amount?: string }
/** Gemini lists the foods in a typed list and/or photos of shelves, the fridge or the freezer. */
export async function readPantryAi(profile: Profile, text: string, images: { mime: string; data: string }[]): Promise<PantryGuess[]> {
  const j = await post('/pantry', { code: profile.ai.code.trim(), text, images }, 90e3);
  return Array.isArray(j?.items) ? j.items : [];
}

export interface BarcodeFood { name: string; brand: string; upc: string; serving: string; source?: string; label?: Label }
/** A scanned barcode, looked up by the team server in USDA FoodData Central, then Open Food Facts. Null when neither has it. */
export async function lookupBarcode(upc: string): Promise<BarcodeFood | null> {
  try {
    const j = await post('/food', { upc }, 25e3);
    return j?.food ?? null;
  } catch (e) {
    if (e instanceof AiError && e.kind === 'server' && /doesn’t have/.test(e.message)) return null;
    throw e;
  }
}

/** Does the team server want a team code? (It doesn't unless the person who set it up chose to.) */
let needs: Promise<boolean> | undefined;
export function serverNeedsCode(): Promise<boolean> {
  if (!aiAvailable()) return Promise.resolve(false);
  needs ??= fetch(`${AI_PROXY}/`).then(r => r.json()).then(j => j?.needsCode !== false).catch(() => { needs = undefined; return true; });
  return needs;
}

/** Foods by name, for logging what was eaten: the team server searches USDA's food lists, then Open Food Facts. */
export async function searchFoods(q: string): Promise<FoundFood[]> {
  try {
    const j = await post('/search', { q: q.trim().slice(0, 60) }, 20e3);
    return Array.isArray(j?.foods) ? j.foods.filter((f: FoundFood) => f && typeof f.name === 'string' && f.label) : [];
  } catch (e) {
    // a team server from before food search answers "Not found."
    if (e instanceof AiError && e.kind === 'server' && /^Not found/.test(e.message))
      throw new AiError('server', 'Searching by name needs the newest team server. For now, scan the barcode, use a food on this phone, or type the numbers.');
    throw e;
  }
}
