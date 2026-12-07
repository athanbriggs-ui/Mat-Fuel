// Which option cards a meal shows, and how the recycle button swaps them.
import { OPTIONS_SHOWN } from '../config';
import type { AiOption, Macros3, Plan, ShownOption } from '../types';
import { ingredientText, itemsDetail, itemsExtras, itemsGrams, kcalOf, optionMacros } from './calc';
import { rankedPool, type Prefs } from './prefs';
import { scaleItems, type ScaledSlot } from './scale';
import { estimateExtras } from './parse';

export const libKey = (id: string) => `lib:${id}`;
export const isLib = (key: string) => key.startsWith('lib:');
const libId = (key: string) => key.slice(4);

export function libraryOption(id: string, slot: ScaledSlot, plan: Plan): ShownOption | null {
  const o = plan.options[id];
  if (!o) return null;
  const items = scaleItems(o, plan.foods, slot.portion);
  return {
    key: libKey(id), source: 'library', name: o.name,
    lines: items.map(([f, q]) => ingredientText(plan.foods[f], q)),
    macros: optionMacros({ items }, plan.foods), why: o.why, grams: itemsGrams(items, plan.foods),
    ...itemsExtras(items, plan.foods), detail: itemsDetail(items, plan.foods),
  };
}
export const isMine = (key: string) => key.startsWith('my:');

/** How a teammate's own meal sits against this meal's target. */
export function fitNote(m: Macros3, t: Macros3): string {
  const k = kcalOf(m), kt = kcalOf(t), d = Math.round(k - kt);
  const parts = [];
  if (Math.abs(d) <= 0.1 * kt) parts.push('Close to this meal’s target.');
  else if (d > 0) parts.push(`About ${d} calories over this meal’s target, so keep another meal on the lighter side.`);
  else parts.push(`About ${-d} calories under this meal’s target; add a side to fill it out.`);
  if (t.P >= 10 && m.P < 0.7 * t.P) parts.push('Light on protein for this meal.');
  return parts.join(' ');
}

export function aiShown(a: AiOption, slot?: Pick<ScaledSlot, 'target'>): ShownOption {
  const mine = isMine(a.key);
  return {
    key: a.key, source: mine ? 'mine' : 'ai', name: a.name, lines: a.lines, macros: { P: a.P, C: a.C, F: a.F, kcal: kcalOf(a) },
    ...(a.grams ? { grams: a.grams } : {}), ...(a.fiber != null ? { fiber: a.fiber } : {}), ...(a.Na != null ? { Na: a.Na } : {}), ...(a.detail ? { detail: a.detail } : {}),
    why: mine ? [a.why, slot ? fitNote(a, slot.target) : ''].filter(Boolean).join(' ') : a.why,
  };
}

export function resolve(key: string, slot: ScaledSlot, plan: Plan, ai: Record<string, AiOption>): ShownOption | null {
  if (isLib(key)) return libraryOption(libId(key), slot, plan);
  return ai[key] ? withExtras(aiShown(ai[key], slot), plan) : null;
}

/** A Gemini idea or own meal without fiber and sodium gets them from the food list, so they always add up. */
export function withExtras(o: ShownOption, plan: Plan): ShownOption {
  if (o.fiber != null && o.Na != null) return o;
  const e = estimateExtras(o.lines, plan.foods);
  return { ...o, fiber: o.fiber ?? e.fiber, Na: o.Na ?? e.Na, detail: o.detail ?? e.detail, estimated: e.skipped };
}

/** The first cards a meal shows: the best built-in fits for this teammate. */
export function defaultKeys(dayId: string, slot: ScaledSlot, prof: Prefs, plan: Plan): string[] {
  return rankedPool(dayId, slot, prof, plan).ids.slice(0, OPTIONS_SHOWN).map(libKey);
}

/** The cards on screen: the saved list (or the default), with the picked card always kept. */
export function shownKeys(saved: string[] | undefined, selected: string | undefined, dayId: string, slot: ScaledSlot, prof: Prefs, plan: Plan, ai: Record<string, AiOption>): string[] {
  let keys = (saved && saved.length ? saved : defaultKeys(dayId, slot, prof, plan)).filter(k => (isLib(k) ? !!plan.options[libId(k)] : !!ai[k]));
  if (selected && !keys.includes(selected) && (isLib(selected) ? plan.options[libId(selected)] : ai[selected])) keys = [selected, ...keys];
  return keys;
}

/**
 * Recycle without AI: the next built-in options for this meal, keeping the picked one first.
 * `exhausted` means the library has nothing this meal isn't already showing.
 */
export function recycleLibrary(dayId: string, slot: ScaledSlot, prof: Prefs, plan: Plan, current: string[], selected: string | undefined, offset: number) {
  const pool = rankedPool(dayId, slot, prof, plan).ids.map(libKey);
  const keep = selected ? [selected] : [];
  const need = OPTIONS_SHOWN - keep.length;
  const n = pool.length;
  const start = n ? (offset + OPTIONS_SHOWN) % n : 0;
  const order = pool.slice(start).concat(pool.slice(0, start)).filter(k => !keep.includes(k));
  const fresh = order.filter(k => !current.includes(k));
  const keys = [...keep, ...fresh.slice(0, need), ...order.filter(k => current.includes(k)).slice(0, Math.max(0, need - fresh.length))];
  return { keys, offset: start, exhausted: fresh.length === 0 };
}
