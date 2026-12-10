// Meals: plan ahead from the ideas for each meal (any of the next days), keep your own meals, and the pantry.
// Planning a meal doesn't count it: that happens when the wrestler taps "Ate this".
import type { ReactNode } from 'react';
import type { AiOption, ShownOption } from '../types';
import { dayExtras, dayTotals, fmt, kcalOf } from '../lib/calc';
import { addDays, isoDate, parseDate } from '../lib/profile';
import { dayInfo, KIND_SHORT, niceDate } from '../lib/schedule';
import { personalize } from '../lib/text';
import { go } from '../lib/route';
import type { DayView } from './Today';
import { MealSection } from './PlanParts';
import { useState } from 'react';

const shift = (iso: string, n: number) => isoDate(addDays(parseDate(iso)!, n));

export function MealsHead({ sub }: { sub: 'ideas' | 'mine' | 'pantry' }) {
  return (
    <>
      <div className="tab-head"><h1>Meals</h1></div>
      <div className="seg" role="group" aria-label="Meals">
        <button type="button" aria-pressed={sub === 'ideas'} onClick={() => go('#meals')}>Ideas</button>
        <button type="button" aria-pressed={sub === 'mine'} onClick={() => go('#meals/mine')}>My meals</button>
        <button type="button" aria-pressed={sub === 'pantry'} onClick={() => go('#meals/pantry')}>Pantry</button>
      </div>
    </>
  );
}

export function MealIdeas({ v, slot, onSlot, onDate, canAi, busy, msgs, pantryOnly, onAnyFood, onPlan, onAte, onRecycle, onCustom, season, onSeason, isSaved, onSave }: {
  v: DayView; slot: string; onSlot: (id: string) => void; onDate: (d: string) => void; canAi: boolean;
  busy: Record<string, boolean>; msgs: Record<string, string>; pantryOnly: (slot: string) => boolean; onAnyFood: (slot: string) => void;
  onPlan: (slot: string, key: string) => void; onAte: (slot: string, key: string) => void; onRecycle: (ids: string[]) => void; onCustom: (slot: string) => void;
  season: Record<string, string>; onSeason: (key: string, id: string) => void;
  isSaved: (o: ShownOption) => boolean; onSave: (o: ShownOption) => void;
}) {
  const { date, today, dp, ds } = v;
  const slots = dp.slots;
  const i = Math.max(0, slots.findIndex(s => s.id === slot));
  const cur = slots[i];
  const days = Array.from({ length: 7 }, (_, k) => shift(today, k)).filter(d => d <= v.max);
  if (date < today) days.unshift(date);
  const anyBusy = slots.some(sl => busy[`${date}:${sl.id}`]);
  // the planned day adds up as meals are planned: calories, fiber and sodium
  const pfs = dayExtras(slots, v.planned);
  const pk = dayTotals(slots, Object.fromEntries(Object.entries(v.planned).map(([k, o]) => [k, o?.macros]))).kcal;
  const dayName = (d: string) => (d === today ? 'Today' : d === shift(today, 1) ? 'Tomorrow' : niceDate(d, { weekday: 'short', month: 'short', day: 'numeric' }));
  return (
    <main className="app tabbed">
      <MealsHead sub="ideas" />
      <div className="grid2 pickers">
        <div className="field">
          <label htmlFor="mi-day">Day</label>
          <select id="mi-day" value={date} onChange={e => onDate(e.target.value)}>
            {days.map(d => <option key={d} value={d}>{dayName(d)} · {v.isFlex(d) ? 'Flex' : KIND_SHORT[dayInfo(d).kind]}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="mi-meal">Meal</label>
          <select id="mi-meal" value={cur?.id} onChange={e => onSlot(e.target.value)}>
            {slots.map(s => <option key={s.id} value={s.id}>{s.label}{ds.ate[s.id] ? ' · eaten' : ds.sel[s.id] ? ' · planned' : ''}</option>)}
          </select>
        </div>
      </div>
      <p className="fine">{date < today ? 'A day that’s gone: mark what you ate.' : 'Plan it saves a meal for later; it counts once you tap Ate this.'}
        {pfs.any && <span className="tnum"> Planned so far: {fmt(pk)} cal · fiber {Math.round(pfs.fiber * 10) / 10} g · sodium {fmt(pfs.Na)} mg.</span>}</p>

      {cur && (
        <MealSection key={`${date}:${cur.id}`} dayId={date} slot={{ ...cur, why: personalize(cur.why, v.nums) }} options={v.shown[i]}
          selected={ds.sel[cur.id]} ate={!!ds.ate[cur.id]} canEat={date <= today}
          canAi={canAi} busy={!!busy[`${date}:${cur.id}`]} msg={msgs[`${date}:${cur.id}`]}
          pantryOnly={pantryOnly(cur.id)} onAnyFood={() => onAnyFood(cur.id)}
          onPlan={key => onPlan(cur.id, key)} onAte={key => onAte(cur.id, key)}
          onRecycle={() => onRecycle([cur.id])} onCustom={() => onCustom(cur.id)}
          season={season} onSeason={onSeason} isSaved={isSaved} onSave={onSave} />
      )}

      <button type="button" className="linkbtn allnew" disabled={anyBusy} onClick={() => onRecycle(slots.map(x => x.id))}>
        {anyBusy ? 'Finding…' : 'New ideas for every meal this day'}
      </button>
      {anyBusy && <p className="notice ai-wait" role="status"><span className="spin" /> Asking Gemini for meals built around your favorites…</p>}
    </main>
  );
}

export function MyMeals({ mine, slotLabel, onPlan, onLog, onEdit, onNew, onDelete }: {
  mine: AiOption[]; slotLabel: string; onPlan: (key: string) => void; onLog: (key: string) => void; onEdit: (key: string) => void; onNew: () => void; onDelete: (key: string) => void;
}) {
  const [armed, setArmed] = useState('');
  return (
    <main className="app tabbed">
      <MealsHead sub="mine" />
      {mine.length === 0 ? (
        <div className="empty-card">
          <h2>Your own meals</h2>
          <p>Eat the same breakfast most days? Mom’s burrito bowl on Sundays? Save it once and it’s one tap after that.</p>
          <ol className="steps">
            <li>Type what’s in it, one food per line (“6 oz chicken”, “1 cup rice”).</li>
            <li>The app counts the calories, protein, carbs and fat. Check them.</li>
            <li>Plan it for any meal, or log it from Food or the + button.</li>
          </ol>
          <button type="button" className="btn primary wide" onClick={onNew}>+ Add your own meal</button>
          <p className="fine">You can also tap Save on any meal idea to keep it here.</p>
        </div>
      ) : (
        <>
          <button type="button" className="btn primary wide" onClick={onNew}>+ Add your own meal</button>
          <ul className="mymeals">
            {mine.map(m => (
              <li key={m.key} className="card">
                <div className="mm-top"><b>{m.name}</b><span className="kc tnum">{fmt(kcalOf(m))} cal</span></div>
                <span className="fine tnum">{Math.round(m.P)}P · {Math.round(m.C)}C · {Math.round(m.F)}F</span>
                {m.lines.length > 0 && (
                  <details className="opt-more"><summary>What’s in it · {m.lines.length} {m.lines.length === 1 ? 'food' : 'foods'}</summary>
                    <ul className="ings">{m.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></details>
                )}
                <div className="row2">
                  <button type="button" className="btn ghost sm" onClick={() => onPlan(m.key)}>Plan for {slotLabel.toLowerCase()}</button>
                  <button type="button" className="btn primary sm" onClick={() => onLog(m.key)}>Log it</button>
                </div>
                <div className="row2">
                  <button type="button" className="btn ghost sm" onClick={() => onEdit(m.key)}>Edit</button>
                  <button type="button" className="btn danger sm" onClick={() => { if (armed === m.key) { onDelete(m.key); setArmed(''); } else setArmed(m.key); }}>
                    {armed === m.key ? 'Tap again to delete' : 'Delete'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

/** First time a meal is planned: a planned meal isn't eaten yet. */
export function PlanTip({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  return (
    <div className="tipmodal" role="dialog" aria-modal="true" aria-labelledby="pt-h">
      <div className="tipmodal-in">
        <h2 id="pt-h">Planned, not eaten yet</h2>
        <p>A planned meal doesn’t count toward your totals until you eat it and tap <b>Ate this</b>, here or on Today.</p>
        <p className="fine">That way your numbers, your streak and what your coach sees are what you really ate.</p>
        {children}
        <button type="button" className="btn primary wide" autoFocus onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}
