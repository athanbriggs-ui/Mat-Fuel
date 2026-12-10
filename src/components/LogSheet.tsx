// Log what was eaten at a meal: tap "Ate this" on what was planned, or find another food (on this phone, or by name in
// USDA's lists and Open Food Facts through the team server), scan its barcode, type its numbers, or describe the meal.
// Each food goes in as soon as it's added; the sheet stays open for the next one.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AiOption, Food, LoggedFood, PantryItem, Profile, ShownOption } from '../types';
import type { ScaledSlot } from '../lib/scale';
import { aiAvailable, AiError, estimateMeal, searchFoods, type BarcodeFood } from '../lib/ai';
import { countMeal } from '../lib/parse';
import { fmt } from '../lib/calc';
import { fromFound, fromMine, fromRecent, localFoods, logged, quickFood, servingsOf, units, type Candidate, type Unit } from '../lib/logfood';
import { ScanSheet } from './Scanner';
import { Barcode, Check, Search, Sparkle, Star } from './Icons';

const r0 = Math.round;
const numOk = (s: string, hi: number) => s.trim() === '' || (Number.isFinite(+s) && +s >= 0 && +s <= hi);

export function LogSheet({ when, slots, start, planned, ate, foods, src, canAi, profile, onLog, onUnlog, onAte, onClose, pick: startPick, scan: startScan, favorites = [], onFav }: {
  when: string;                                    // "today", "yesterday"
  slots: ScaledSlot[]; start?: string;
  planned: Record<string, ShownOption | undefined>; ate: Record<string, boolean>; foods: Record<string, LoggedFood[]>;
  src: { foods: Record<string, Food>; pantry: PantryItem[]; mine: AiOption[]; recent: LoggedFood[] };
  canAi: boolean; profile: Profile;
  onLog: (slot: string, f: LoggedFood) => void; onUnlog: (slot: string, id: string) => void; onAte: (slot: string) => void; onClose: () => void;
  pick?: Candidate; scan?: boolean;                // open with this food chosen, or with the barcode scanner
  favorites?: LoggedFood[]; onFav?: (f: LoggedFood) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const [slot, setSlot] = useState(start ?? slots[0]?.id);
  const cur = slots.find(s => s.id === slot) ?? slots[0];
  const [mode, setMode] = useState<'find' | 'quick' | 'describe'>('find');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; list: Candidate[] } | null>(null);
  const [looking, setLooking] = useState(false);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<Candidate | null>(startPick ?? null);
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<Unit>('serving');
  const [scan, setScan] = useState(!!startScan);
  const [lists, setLists] = useState<'recent' | 'fav' | 'mine'>('recent');
  const [added, setAdded] = useState('');
  const [qn, setQn] = useState({ name: '', P: '', C: '', F: '', kcal: '' });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const local = useMemo(() => localFoods(q, src), [q, src]);
  // before anything is typed: foods logged lately, favorites, or your own meals
  const starter = useMemo(() => (lists === 'recent' ? src.recent.slice(0, 12).map(fromRecent)
    : lists === 'fav' ? favorites.map(f => ({ ...fromRecent(f), key: `fav:${f.id}`, note: 'Favorite' }))
      : src.mine.map(fromMine)), [lists, src, favorites]);
  const favOf = (c: Candidate) => favorites.find(f => f.name.toLowerCase() === c.name.toLowerCase());
  const server = aiAvailable();

  // search USDA and Open Food Facts as they type (a short pause first, so it doesn't fire on every letter)
  const latest = useRef('');
  useEffect(() => {
    const t = q.trim();
    latest.current = t;
    setErr('');
    if (!server || t.length < 3 || mode !== 'find') { setLooking(false); return; }
    setLooking(true);
    const timer = window.setTimeout(async () => {
      try {
        const got = await searchFoods(t);
        if (latest.current === t) setFound({ q: t, list: got.map((f, i) => fromFound(f as never, i)) });
      } catch (e) {
        if (latest.current === t) setErr((e as AiError).message || 'Couldn’t search the food lists.');
      } finally { if (latest.current === t) setLooking(false); }
    }, 450);
    return () => clearTimeout(timer);
  }, [q, server, mode]);

  const choose = (c: Candidate) => { setPick(c); setAmount('1'); setUnit('serving'); setAdded(''); };
  const amt = Number(amount);
  const preview = pick ? logged(pick, amt, unit) : null;
  const add = (f: LoggedFood | null) => {
    if (!f || !cur) return;
    onLog(cur.id, f);
    setAdded(`Added ${f.name} to ${cur.label.toLowerCase()}.`);
    setPick(null); setQ(''); setFound(null);
  };
  const fromScan = (b: BarcodeFood) => { setScan(false); if (b.label) choose(fromFound(b as never)); };

  const describe = async () => {
    const t = text.trim();
    if (!t) return;
    setMsg(''); setBusy(true);
    try {
      if (canAi) {
        const e = await estimateMeal(profile, t, '');
        choose({ key: 'ai', name: e.name, src: 'ai', serving: '1 meal', per: { P: e.P, C: e.C, F: e.F, kcal: r0(4 * e.P + 4 * e.C + 9 * e.F), ...(e.fiber != null ? { fiber: e.fiber } : {}), ...(e.Na != null ? { Na: e.Na } : {}) },
          ...(e.grams ? { grams: e.grams } : {}), note: `Counted by Gemini: ${e.lines.join(', ')}` });
      } else {
        const c = countMeal(t, src.foods);
        if (!c.lines.length || c.unknown.length === c.lines.length) { setMsg('None of that is on the built-in food list. Search for it by name, or type the numbers.'); return; }
        choose({ key: 'count', name: t.split(/\n|,/)[0].slice(0, 50), src: 'food', serving: '1 meal', per: { P: c.P, C: c.C, F: c.F, kcal: r0(4 * c.P + 4 * c.C + 9 * c.F), ...(c.fiber != null ? { fiber: c.fiber } : {}), ...(c.Na != null ? { Na: c.Na } : {}) },
          ...(c.grams ? { grams: c.grams } : {}), note: c.unknown.length ? `Not counted (not on the food list): ${c.unknown.join(', ')}` : 'Counted from the built-in food list' });
      }
      setText(''); setMode('find');
    } catch (e) {
      setMsg(`${(e as Error).message} You can type the numbers instead.`);
    } finally { setBusy(false); }
  };

  const qnOk = numOk(qn.P, 400) && numOk(qn.C, 600) && numOk(qn.F, 250) && numOk(qn.kcal, 5000) && [qn.P, qn.C, qn.F].some(v => +v > 0);
  const p = cur ? planned[cur.id] : undefined;
  const here = cur ? foods[cur.id] ?? [] : [];
  const typed = !!q.trim();
  const list = !typed ? starter : [...local, ...(found && found.q === q.trim() ? found.list.filter(c => !local.some(l => l.name.toLowerCase() === c.name.toLowerCase() && l.serving === c.serving)) : [])];

  return (
    <dialog ref={ref} className="sheet logsheet" aria-labelledby="log-h" onClose={onClose}>
      <div className="sheet-head">
        <div>
          <h2 id="log-h">Log food</h2>
          <p className="sub">What you ate {when}. It counts as soon as you add it.</p>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>Done</button>
      </div>

      <div className="chips one slotchips" role="radiogroup" aria-label="Which meal">
        {slots.map(s => (
          <button key={s.id} type="button" className="chip" role="radio" aria-checked={s.id === cur?.id} aria-pressed={s.id === cur?.id}
            onClick={() => { setSlot(s.id); setAdded(''); }}>{s.label}{(foods[s.id]?.length || ate[s.id]) ? ' ✓' : ''}</button>
        ))}
      </div>

      {added && <p className="notice good" role="status">{added} Add more, or tap Done.</p>}

      {p && cur && !pick && (
        <div className={`planned-card${ate[cur.id] ? ' on' : ''}`}>
          <div>
            <span className="fine">{ate[cur.id] ? 'Eaten' : 'Planned'}</span>
            <b>{p.name}</b>
            <span className="fine tnum">{fmt(p.macros.kcal * cur.mult)} cal · {r0(p.macros.P * cur.mult)}P {r0(p.macros.C * cur.mult)}C {r0(p.macros.F * cur.mult)}F</span>
          </div>
          <button type="button" className={`btn ${ate[cur.id] ? 'ghost' : 'primary'} sm`} aria-pressed={!!ate[cur.id]} onClick={() => onAte(cur.id)}>
            {ate[cur.id] ? 'Undo' : <><Check />Ate this</>}
          </button>
        </div>
      )}

      {pick ? (
        <div className="serve" role="group" aria-labelledby="serve-h">
          <p className="serve-name" id="serve-h"><b>{pick.name}</b>{pick.brand ? <span className="sub"> · {pick.brand}</span> : null}</p>
          <p className="fine tnum">{pick.note ? `${pick.note} · ` : ''}per {pick.serving}: {fmt(pick.per.kcal)} cal · {pick.per.P}P {pick.per.C}C {pick.per.F}F</p>
          <div className="serve-row">
            <div className="field">
              <label htmlFor="serve-amt">How much</label>
              <input id="serve-amt" type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={e => setAmount(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="serve-unit">of</label>
              <select id="serve-unit" value={unit} onChange={e => {
                const u = e.target.value as Unit;
                // keep the same amount of food when switching units
                const k = servingsOf(pick, amt, unit);
                const one = servingsOf(pick, 1, u);
                if (k > 0 && one > 0) setAmount(String(Math.round((k / one) * 10) / 10));
                setUnit(u);
              }}>
                {units(pick).map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
            </div>
          </div>
          <p className="serve-tot tnum" aria-live="polite">{preview ? <>= <b>{fmt(preview.kcal)} cal</b> · {r0(preview.P)}P · {r0(preview.C)}C · {r0(preview.F)}F</> : 'Type how much you ate.'}</p>
          {onFav && preview && (
            <button type="button" className="linkbtn starlink" aria-pressed={!!favOf(pick)} onClick={() => { const f = favOf(pick); onFav(f ?? preview); }}>
              <Star />{favOf(pick) ? 'In your favorites (tap to remove)' : 'Add to favorites'}
            </button>
          )}
          <div className="row2">
            <button type="button" className="btn ghost" onClick={() => setPick(null)}>Back</button>
            <button type="button" className="btn primary" disabled={!preview} onClick={() => add(preview)}>Add to {cur?.label.toLowerCase()}</button>
          </div>
        </div>
      ) : (
        <>
          <div className="seg" role="group" aria-label="How to add it">
            <button type="button" aria-pressed={mode === 'find'} onClick={() => setMode('find')}>Find a food</button>
            <button type="button" aria-pressed={mode === 'quick'} onClick={() => setMode('quick')}>Type numbers</button>
            <button type="button" aria-pressed={mode === 'describe'} onClick={() => setMode('describe')}>Describe it</button>
          </div>

          {mode === 'find' && (
            <>
              <div className="findrow">
                <div className="searchbox">
                  <Search />
                  <input type="search" aria-label="Search foods" placeholder={server ? 'Search foods, e.g. bagel' : 'Search your foods'} value={q} onChange={e => setQ(e.target.value)} autoComplete="off" />
                </div>
                {server && <button type="button" className="btn ghost scanbtn" onClick={() => setScan(true)} aria-label="Scan a barcode"><Barcode /></button>}
              </div>
              {!typed && (
                <div className="seg sm" role="group" aria-label="Which list">
                  <button type="button" aria-pressed={lists === 'recent'} onClick={() => setLists('recent')}>Recent</button>
                  <button type="button" aria-pressed={lists === 'fav'} onClick={() => setLists('fav')}>Favorites</button>
                  <button type="button" aria-pressed={lists === 'mine'} onClick={() => setLists('mine')}>My meals</button>
                </div>
              )}
              {!typed && !list.length && <p className="empty">{lists === 'recent' ? 'Foods you log show up here with the amount you had.' : lists === 'fav' ? 'Star a food when you add it to keep it here.' : 'No meals of your own yet. Add one in Meals › My meals.'}</p>}
              {list.length > 0 && (
                <ul className="flist">
                  {list.map(c => (
                    <li key={c.key}>
                      <button type="button" onClick={() => choose(c)}>
                        <span className="fl-name">{c.name}{c.brand ? <span className="sub"> · {c.brand}</span> : null}</span>
                        <span className="fl-sub tnum">{fmt(c.per.kcal)} cal per {c.serving} · {c.note}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {looking && <p className="notice" role="status"><span className="spin" /> Searching USDA and Open Food Facts…</p>}
              {err && <p className="notice warn" role="alert">{err}</p>}
              {q.trim().length >= 3 && !looking && !list.length && !err && <p className="notice">No foods match. Try fewer words, scan the barcode, or type the numbers.</p>}
              {!server && <p className="fine">Searching every food by name and scanning barcodes need the team server. You can still log foods on this phone, type numbers, or describe a meal.</p>}
            </>
          )}

          {mode === 'quick' && (
            <form className="quick" onSubmit={e => { e.preventDefault(); if (qnOk) { add(quickFood(qn.name, +qn.P || 0, +qn.C || 0, +qn.F || 0, qn.kcal.trim() ? +qn.kcal : undefined)); setQn({ name: '', P: '', C: '', F: '', kcal: '' }); } }}>
              <div className="field">
                <label htmlFor="qn-name">What was it <span className="hint">(optional)</span></label>
                <input id="qn-name" type="text" maxLength={60} value={qn.name} onChange={e => setQn({ ...qn, name: e.target.value })} placeholder="e.g. Team dinner pasta" />
              </div>
              <div className="grid3">
                {(['P', 'C', 'F'] as const).map(k => (
                  <div key={k} className="field">
                    <label htmlFor={`qn-${k}`}>{k === 'P' ? 'Protein' : k === 'C' ? 'Carbs' : 'Fat'}</label>
                    <div className="unit"><input id={`qn-${k}`} type="number" inputMode="decimal" min={0} value={qn[k]} onChange={e => setQn({ ...qn, [k]: e.target.value })} /><em>g</em></div>
                  </div>
                ))}
              </div>
              <div className="field">
                <label htmlFor="qn-kcal">Calories <span className="hint">(optional; worked out from the grams if empty)</span></label>
                <input id="qn-kcal" type="number" inputMode="numeric" min={0} value={qn.kcal} onChange={e => setQn({ ...qn, kcal: e.target.value })}
                  placeholder={qnOk ? String(r0(4 * (+qn.P || 0) + 4 * (+qn.C || 0) + 9 * (+qn.F || 0))) : ''} />
              </div>
              <button type="submit" className="btn primary" disabled={!qnOk}>Add to {cur?.label.toLowerCase()}</button>
            </form>
          )}

          {mode === 'describe' && (
            <div className="quick">
              <div className="field">
                <label htmlFor="ds-text">What did you eat?</label>
                <textarea id="ds-text" rows={3} maxLength={600} value={text} onChange={e => setText(e.target.value)} placeholder={'2 eggs, 1 slice toast with jam\na banana'} />
                <span className="hint">{canAi ? 'Gemini counts it; you check the numbers before it’s added.' : 'Counted from the built-in food list, one food per line. Turn on AI meal ideas in Me to count anything.'}</span>
              </div>
              <button type="button" className="btn primary" disabled={!text.trim() || busy} onClick={describe}>
                {busy ? <><span className="spin" /> Counting…</> : canAi ? <><Sparkle /> Count it</> : 'Count it'}
              </button>
              {msg && <p className="notice warn" role="alert">{msg}</p>}
            </div>
          )}
        </>
      )}

      {here.length > 0 && (
        <div className="logged-here">
          <p className="h">Logged at {cur?.label.toLowerCase()}</p>
          <ul className="yd-foods">
            {here.map(f => (
              <li key={f.id}>
                <span>{f.name}{f.amount ? <span className="sub"> · {f.amount}</span> : null}{f.src === 'munchmark' ? <span className="sub"> · from Munchmark</span> : null}</span>
                <span className="tnum">{fmt(f.kcal)}</span>
                <button type="button" className="xbtn" aria-label={`Remove ${f.name}`} onClick={() => cur && onUnlog(cur.id, f.id)}>×</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {scan && <ScanSheet onClose={() => setScan(false)} onFound={fromScan} />}
    </dialog>
  );
}
