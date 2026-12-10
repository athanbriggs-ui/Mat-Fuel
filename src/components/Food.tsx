// Food: the everyday logging screen. Search or scan, re-log a recent food, a favorite or one of your own meals in a tap,
// and the day's food diary, where each entry can be changed, moved to another meal, logged again, starred or removed.
import { useEffect, useRef, useState } from 'react';
import type { AiOption, LoggedFood, ShownOption } from '../types';
import type { ScaledSlot } from '../lib/scale';
import { fmt } from '../lib/calc';
import { again, fromMine, fromRecent, mealFoods, rescale, type Candidate } from '../lib/logfood';
import { Barcode, Check, Left, Right, Search, Star } from './Icons';

const r0 = Math.round;

export interface FoodProps {
  date: string; title: string; canPrev: boolean; canNext: boolean; onDay: (step: number) => void;
  slots: ScaledSlot[]; start?: string;
  planned: Record<string, ShownOption | undefined>; ate: Record<string, boolean>; foods: Record<string, LoggedFood[]>;
  totals: { kcal: number; P: number; C: number; F: number }; target: { kcal: number };
  recent: LoggedFood[]; favorites: LoggedFood[]; mine: AiOption[]; server: boolean;
  onSearch: (slot: string) => void; onScan: (slot: string) => void; onPick: (slot: string, c: Candidate) => void;
  onAdd: (slot: string, f: LoggedFood) => void; onEdit: (slot: string, f: LoggedFood) => void; onMove: (from: string, to: string, id: string) => void;
  onRemove: (slot: string, id: string) => void; onFav: (f: LoggedFood) => void; onSplit: (slot: string, foods: LoggedFood[]) => void;
  onAte: (slot: string) => void;
}

const favKey = (f: LoggedFood) => `${f.name.toLowerCase()}|${f.amount}`;

export function FoodTab(p: FoodProps) {
  const [slot, setSlot] = useState(p.start ?? p.slots[0]?.id);
  useEffect(() => { if (p.start) setSlot(p.start); }, [p.date]);   // eslint-disable-line react-hooks/exhaustive-deps
  const cur = p.slots.find(s => s.id === slot) ?? p.slots[0];
  const [list, setList] = useState<'recent' | 'fav' | 'mine'>('recent');
  const [open, setOpen] = useState<{ slot: string; id: string } | null>(null);
  const [split, setSplit] = useState<string | null>(null);
  const favs = new Set(p.favorites.map(favKey));
  const left = p.target.kcal - p.totals.kcal;
  const quick = (f: LoggedFood) => p.onAdd(cur.id, again(f));

  const rows: { key: string; name: string; sub: string; food?: LoggedFood; cand: Candidate }[] =
    list === 'recent' ? p.recent.slice(0, 15).map(f => ({ key: f.id, name: f.name, sub: `${f.amount || '1 serving'} · ${fmt(f.kcal)} cal`, food: f, cand: fromRecent(f) }))
      : list === 'fav' ? p.favorites.map(f => ({ key: f.id, name: f.name, sub: `${f.amount || '1 serving'} · ${fmt(f.kcal)} cal`, food: f, cand: { ...fromRecent(f), note: 'Favorite' } }))
        : p.mine.map(m => { const c = fromMine(m); return { key: m.key, name: m.name, sub: `1 meal · ${fmt(c.per.kcal)} cal`, cand: c }; });
  const empty = list === 'recent' ? 'Foods you log show up here, with the amount you had, so next time it’s one tap.'
    : list === 'fav' ? 'Tap the star on a food to keep it here.'
      : 'Meals you make often. Add one in Meals › My meals, then log it here in one tap.';

  const openFood = open ? (p.foods[open.slot] ?? []).find(f => f.id === open.id) : undefined;
  const splitSlot = split ? p.slots.find(s => s.id === split) : undefined;
  const splitMeal = splitSlot ? p.planned[splitSlot.id] : undefined;

  return (
    <main className="app tabbed food">
      <div className="tab-head"><h1>Food</h1></div>

      <section className="food-day" aria-label="Which day">
        <button type="button" className="iconbtn sm" aria-label="Previous day" disabled={!p.canPrev} onClick={() => p.onDay(-1)}><Left /></button>
        <p className="tnum"><b>{p.title}</b> · {fmt(p.totals.kcal)} of {fmt(p.target.kcal)} cal{left > 0 ? ` · ${fmt(left)} left` : ''}</p>
        <button type="button" className="iconbtn sm" aria-label="Next day" disabled={!p.canNext} onClick={() => p.onDay(1)}><Right /></button>
      </section>

      <div className="field food-to">
        <label htmlFor="food-slot">Add to</label>
        <select id="food-slot" value={cur?.id} onChange={e => setSlot(e.target.value)}>
          {p.slots.map(s => <option key={s.id} value={s.id}>{s.label}{(p.foods[s.id]?.length || p.ate[s.id]) ? ' ✓' : ''}</option>)}
        </select>
      </div>

      <div className="findrow">
        <button type="button" className="searchbox as-btn" onClick={() => p.onSearch(cur.id)}>
          <Search /><span>{p.server ? 'Search foods, e.g. bagel' : 'Search your foods'}</span>
        </button>
        {p.server && <button type="button" className="btn ghost scanbtn" aria-label="Scan a barcode" onClick={() => p.onScan(cur.id)}><Barcode /></button>}
      </div>

      <section className="sec" aria-label="Quick add">
        <div className="seg" role="group" aria-label="Which list">
          <button type="button" aria-pressed={list === 'recent'} onClick={() => setList('recent')}>Recent</button>
          <button type="button" aria-pressed={list === 'fav'} onClick={() => setList('fav')}>Favorites</button>
          <button type="button" aria-pressed={list === 'mine'} onClick={() => setList('mine')}>My meals</button>
        </div>
        {rows.length ? (
          <ul className="qlist">
            {rows.map(r => (
              <li key={r.key}>
                <button type="button" className="q-main" onClick={() => p.onPick(cur.id, r.cand)} aria-label={`${r.name}, ${r.sub}. Change the amount`}>
                  <span className="q-name">{r.name}</span><span className="q-sub tnum">{r.sub}</span>
                </button>
                {r.food && (
                  <button type="button" className={`starbtn${favs.has(favKey(r.food)) ? ' on' : ''}`} aria-pressed={favs.has(favKey(r.food))}
                    aria-label={favs.has(favKey(r.food)) ? `Remove ${r.name} from favorites` : `Add ${r.name} to favorites`} onClick={() => p.onFav(r.food!)}><Star /></button>
                )}
                <button type="button" className="addbtn" aria-label={`Add ${r.name} to ${cur.label.toLowerCase()}`}
                  onClick={() => (r.food ? quick(r.food) : p.onPick(cur.id, r.cand))}>+</button>
              </li>
            ))}
          </ul>
        ) : <p className="empty">{empty}</p>}
      </section>

      <section className="sec diary" aria-labelledby="diary-h">
        <div className="sec-head"><h2 className="h" id="diary-h">Food diary</h2><span className="fine tnum">{r0(p.totals.P)}P · {r0(p.totals.C)}C · {r0(p.totals.F)}F</span></div>
        {p.slots.map(s => {
          const o = p.planned[s.id];
          const ate = !!p.ate[s.id] && !!o;
          const fs = p.foods[s.id] ?? [];
          const kc = (ate ? o!.macros.kcal * s.mult : 0) + fs.reduce((a, f) => a + f.kcal, 0);
          return (
            <div key={s.id} className="dmeal">
              <p className="dmeal-h"><b>{s.label}</b><span className="tnum">{kc ? `${fmt(kc)} cal` : ''}</span></p>
              {!ate && !fs.length && <p className="fine">Nothing logged{o ? ` · planned: ${o.name}` : ''}</p>}
              <ul className="dlist">
                {ate && (
                  <li className="dmeal-planned">
                    <span className="d-t"><span className="st-tag st-eaten">Eaten</span> {o!.name}<small className="tnum">{r0(o!.macros.P * s.mult)}P · {r0(o!.macros.C * s.mult)}C · {r0(o!.macros.F * s.mult)}F</small></span>
                    <span className="tnum">{fmt(o!.macros.kcal * s.mult)}</span>
                    <button type="button" className="btn ghost sm" onClick={() => setSplit(s.id)}>Edit</button>
                  </li>
                )}
                {fs.map(f => (
                  <li key={f.id}>
                    <button type="button" className="d-main" onClick={() => setOpen({ slot: s.id, id: f.id })} aria-label={`${f.name}, ${f.amount}. Change, move or remove`}>
                      <span className="d-t">{f.name}<small>{[f.amount, f.src === 'munchmark' ? 'from Munchmark' : ''].filter(Boolean).join(' · ')}</small></span>
                      <span className="tnum">{fmt(f.kcal)}</span>
                      <span className="d-more" aria-hidden="true">⋯</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {open && openFood && (
        <FoodEditSheet key={open.id} food={openFood} slot={open.slot} slots={p.slots} fav={favs.has(favKey(openFood))}
          onSave={f => p.onEdit(open.slot, f)} onMove={to => { p.onMove(open.slot, to, open.id); setOpen({ slot: to, id: open.id }); }}
          onAgain={() => p.onAdd(open.slot, again(openFood))} onFav={() => p.onFav(openFood)}
          onRemove={() => { p.onRemove(open.slot, open.id); setOpen(null); }} onClose={() => setOpen(null)} />
      )}
      {splitSlot && splitMeal && (
        <SplitSheet name={splitMeal.name} lines={splitMeal.lines}
          onSplit={() => { p.onSplit(splitSlot.id, mealFoods(splitMeal, splitSlot.mult)); setSplit(null); }}
          onUndo={() => { p.onAte(splitSlot.id); setSplit(null); }} onClose={() => setSplit(null)} />
      )}
    </main>
  );
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return { ref, props: { onClose } };
}

/** One logged food: change how much, move it to another meal, log it again, star it, or remove it. */
function FoodEditSheet({ food, slot, slots, fav, onSave, onMove, onAgain, onFav, onRemove, onClose }: {
  food: LoggedFood; slot: string; slots: ScaledSlot[]; fav: boolean;
  onSave: (f: LoggedFood) => void; onMove: (to: string) => void; onAgain: () => void; onFav: () => void; onRemove: () => void; onClose: () => void;
}) {
  const { ref, props } = useDialog(onClose);
  const [x, setX] = useState(String(food.x ?? 1));
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState('');
  const next = rescale(food, Number(x));
  const baseAmount = food.base?.amount ?? food.amount;
  const changed = next && Number(x) !== (food.x ?? 1);
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="fe-h" {...props}>
      <div className="sheet-head">
        <div><h2 id="fe-h">{food.name}</h2><p className="sub tnum">{food.amount || '1 serving'} · {fmt(food.kcal)} cal · {r0(food.P)}P {r0(food.C)}C {r0(food.F)}F</p></div>
        <button type="button" className="btn ghost sm" onClick={close}>Done</button>
      </div>
      {msg && <p className="notice good" role="status">{msg}</p>}
      <div className="serve-row">
        <div className="field">
          <label htmlFor="fe-x">How much</label>
          <input id="fe-x" type="number" inputMode="decimal" min={0} step="any" value={x} onChange={e => setX(e.target.value)} />
        </div>
        <div className="field"><label htmlFor="fe-x">of</label><p className="fe-of">× {baseAmount || '1 serving'}</p></div>
      </div>
      <p className="serve-tot tnum" aria-live="polite">{next ? <>= <b>{fmt(next.kcal)} cal</b> · {r0(next.P)}P · {r0(next.C)}C · {r0(next.F)}F</> : 'Type how much you ate.'}</p>
      <button type="button" className="btn primary" disabled={!changed} onClick={() => { if (next) { onSave(next); setMsg(`Changed to ${next.amount}.`); } }}>Save amount</button>
      <div className="field">
        <label htmlFor="fe-move">Meal</label>
        <select id="fe-move" value={slot} onChange={e => { onMove(e.target.value); setMsg(`Moved to ${slots.find(s => s.id === e.target.value)?.label.toLowerCase()}.`); }}>
          {slots.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div className="row2">
        <button type="button" className="btn ghost" onClick={() => { onAgain(); setMsg('Logged again.'); }}>Log again</button>
        <button type="button" className="btn ghost" aria-pressed={fav} onClick={onFav}><Star />{fav ? 'Favorite' : 'Add to favorites'}</button>
      </div>
      {sure
        ? <div className="row2"><button type="button" className="btn ghost" onClick={() => setSure(false)}>Keep it</button><button type="button" className="btn danger" onClick={onRemove}>Yes, remove</button></div>
        : <button type="button" className="btn danger" onClick={() => setSure(true)}>Remove</button>}
    </dialog>
  );
}

/** An eaten planned meal: split it into its foods to change them, or undo "Ate this". */
function SplitSheet({ name, lines, onSplit, onUndo, onClose }: { name: string; lines: string[]; onSplit: () => void; onUndo: () => void; onClose: () => void }) {
  const { ref, props } = useDialog(onClose);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sp-h" {...props}>
      <div className="sheet-head">
        <div><h2 id="sp-h">{name}</h2><p className="sub">Eaten. It counts as one meal.</p></div>
        <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>Done</button>
      </div>
      <ul className="tips">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      <p className="fine">Had a little more or less of something, or skipped a part? Split it into its foods; your totals stay the same until you change one.</p>
      <button type="button" className="btn primary" onClick={onSplit}><Check />Split into foods</button>
      <button type="button" className="btn ghost" onClick={onUndo}>I didn’t eat this (undo)</button>
    </dialog>
  );
}
