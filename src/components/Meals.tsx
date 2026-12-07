// Meals: plan ahead from the ideas for each meal (any of the next days), keep your own meals, and the pantry.
// Planning a meal doesn't count it: that happens when the wrestler taps "Ate this".
import type { ReactNode } from 'react';
import type { AiOption } from '../types';
import { dayExtras, dayTotals, fmt, kcalOf } from '../lib/calc';
import { addDays, isoDate, parseDate } from '../lib/profile';
import { dayInfo, KIND_SHORT, niceDate } from '../lib/schedule';
import { personalize } from '../lib/text';
import { go } from '../lib/route';
import type { DayView } from './Today';
import { MealSection } from './PlanParts';
import { Recycle, Sparkle } from './Icons';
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

export function MealIdeas({ v, slot, onSlot, onDate, canAi, busy, msgs, pantryOnly, onAnyFood, onPlan, onAte, onRecycle, onCustom, season, onSeason }: {
  v: DayView; slot: string; onSlot: (id: string) => void; onDate: (d: string) => void; canAi: boolean;
  busy: Record<string, boolean>; msgs: Record<string, string>; pantryOnly: (slot: string) => boolean; onAnyFood: (slot: string) => void;
  onPlan: (slot: string, key: string) => void; onAte: (slot: string, key: string) => void; onRecycle: (ids: string[]) => void; onCustom: (slot: string) => void;
  season: Record<string, string>; onSeason: (key: string, id: string) => void;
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
  return (
    <main className="app tabbed">
      <MealsHead sub="ideas" />
      <div className="chips one daychips" role="radiogroup" aria-label="Which day">
        {days.map(d => {
          const k = dayInfo(d).kind;
          return (
            <button key={d} type="button" className={`chip dchip k-${k}`} role="radio" aria-checked={d === date} aria-pressed={d === date} onClick={() => onDate(d)}>
              <b>{d === today ? 'Today' : d === shift(today, 1) ? 'Tomorrow' : niceDate(d, { weekday: 'short', day: 'numeric' })}</b>
              <small>{v.isFlex(d) ? 'Flex' : KIND_SHORT[k]}</small>
            </button>
          );
        })}
      </div>
      <p className="fine">{date < today ? 'A day that’s gone: mark what you ate.' : 'Plan meals ahead, then tap Ate this once you’ve eaten. Planned meals don’t count until then.'}</p>

      <div className="chips one slotchips" role="radiogroup" aria-label="Which meal">
        {slots.map(s => {
          const st = ds.ate[s.id] ? ' · ate' : ds.sel[s.id] ? ' · planned' : '';
          return <button key={s.id} type="button" className={`chip${st ? ' has' : ''}`} role="radio" aria-checked={s.id === cur.id} aria-pressed={s.id === cur.id} onClick={() => onSlot(s.id)}>{s.label}{st && <small>{st}</small>}</button>;
        })}
      </div>

      {pfs.any && (
        <p className="fuel-line tnum fuel-fs plan-fs" aria-label="The planned day adds up to">
          <span><b>Planned day</b></span><span>{fmt(pk)} cal</span><span>fiber {Math.round(pfs.fiber * 10) / 10} g</span><span>sodium {fmt(pfs.Na)} mg</span>
        </p>
      )}

      {cur && (
        <MealSection key={`${date}:${cur.id}`} dayId={date} slot={{ ...cur, why: personalize(cur.why, v.nums) }} options={v.shown[i]}
          selected={ds.sel[cur.id]} ate={!!ds.ate[cur.id]} canEat={date <= today}
          canAi={canAi} busy={!!busy[`${date}:${cur.id}`]} msg={msgs[`${date}:${cur.id}`]}
          pantryOnly={pantryOnly(cur.id)} onAnyFood={() => onAnyFood(cur.id)}
          onPlan={key => onPlan(cur.id, key)} onAte={key => onAte(cur.id, key)}
          onRecycle={() => onRecycle([cur.id])} onCustom={() => onCustom(cur.id)}
          season={season} onSeason={onSeason} />
      )}

      <div className="meal-nav">
        <button type="button" className="btn ghost sm" disabled={i === 0} onClick={() => onSlot(slots[i - 1].id)}>← {slots[i - 1]?.label ?? 'Previous'}</button>
        <button type="button" className="btn ghost sm" disabled={i >= slots.length - 1} onClick={() => onSlot(slots[i + 1].id)}>{slots[i + 1]?.label ?? 'Next'} →</button>
      </div>

      <section className="sec" aria-label="Every meal">
        <button type="button" className="btn ghost wide" disabled={anyBusy} onClick={() => onRecycle(slots.map(x => x.id))}>
          {canAi ? <Sparkle /> : <Recycle />}{anyBusy ? 'Finding…' : 'New ideas for every meal this day'}
        </button>
        {anyBusy && <p className="notice ai-wait" role="status"><span className="spin" /> Asking Gemini for meals built around your favorites…</p>}
      </section>
    </main>
  );
}

export function MyMeals({ mine, slotLabel, onPlan, onNew, onDelete }: {
  mine: AiOption[]; slotLabel: string; onPlan: (key: string) => void; onNew: () => void; onDelete: (key: string) => void;
}) {
  const [armed, setArmed] = useState('');
  return (
    <main className="app tabbed">
      <MealsHead sub="mine" />
      <p className="fine">Meals you make often. Count one once, then plan it any day, or log it from the + button.</p>
      <button type="button" className="btn primary wide" onClick={onNew}>+ Add your own meal</button>
      {mine.length === 0
        ? <p className="notice">No meals of your own yet. Add one: type what’s in it and it gets counted for you.</p>
        : (
          <ul className="mymeals">
            {mine.map(m => (
              <li key={m.key} className="card">
                <div className="mm-top"><b>{m.name}</b><span className="kc tnum">{fmt(kcalOf(m))} cal</span></div>
                <span className="fine tnum">{Math.round(m.P)}P · {Math.round(m.C)}C · {Math.round(m.F)}F</span>
                {m.lines.length > 0 && <ul className="ings">{m.lines.slice(0, 6).map((l, i) => <li key={i}>{l}</li>)}</ul>}
                <div className="row2">
                  <button type="button" className="btn ghost sm" onClick={() => onPlan(m.key)}>Plan for {slotLabel.toLowerCase()}</button>
                  <button type="button" className="btn danger sm" onClick={() => { if (armed === m.key) { onDelete(m.key); setArmed(''); } else setArmed(m.key); }}>
                    {armed === m.key ? 'Tap again to delete' : 'Delete'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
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
