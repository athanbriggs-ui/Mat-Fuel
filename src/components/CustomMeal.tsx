// A teammate's own meal: type what's in it, count it (Gemini or the built-in food list, or by hand), save, reuse.
import { useEffect, useRef, useState } from 'react';
import type { AiOption, Plan, Profile } from '../types';
import type { ScaledSlot } from '../lib/scale';
import { countMeal, mealLines } from '../lib/parse';
import { estimateMeal } from '../lib/ai';
import { fmt, kcalOf } from '../lib/calc';
import { fitNote } from '../lib/options';
import { Sparkle } from './Icons';

const r0 = Math.round;
const newKey = () => `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const numOk = (s: string, hi: number) => s.trim() !== '' && Number.isFinite(+s) && +s >= 0 && +s <= hi;

export function CustomMealSheet({ slot, saved, canAi, profile, foods, onSave, onAdd, onDelete, onClose, edit: editFirst }: {
  slot: ScaledSlot; saved: AiOption[]; canAi: boolean; profile: Profile; foods: Plan['foods'];
  onSave: (m: AiOption) => void; onAdd: (key: string) => void; onDelete: (key: string) => void; onClose: () => void;
  edit?: string;   // open with this saved meal ready to change
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pick, setPick] = useState('');
  const [editKey, setEditKey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [lines, setLines] = useState<string[] | null>(null);   // ingredient lines after counting
  const [P, setP] = useState(''); const [C, setC] = useState(''); const [F, setF] = useState('');
  const [msg, setMsg] = useState<{ kind: 'good' | 'warn' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState<Pick<AiOption, 'grams' | 'fiber' | 'Na' | 'detail'>>({});   // weight, fiber, sodium, when the count knows them
  const keep = (x: Pick<AiOption, 'grams' | 'fiber' | 'Na' | 'detail'>) => setExtra({
    ...(x.grams ? { grams: x.grams } : {}), ...(x.fiber != null ? { fiber: x.fiber } : {}), ...(x.Na != null ? { Na: x.Na } : {}), ...(x.detail ? { detail: x.detail } : {}) });
  const [delArmed, setDelArmed] = useState(false);

  // Opens as a modal. No close on cleanup: that would fire onClose; removing the element ends the modal anyway.
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);

  const t = slot.target;
  const macrosOk = numOk(P, 400) && numOk(C, 600) && numOk(F, 250);
  const m = macrosOk ? { P: +P, C: +C, F: +F } : null;
  const canSave = !!m && kcalOf(m) > 0 && (name.trim() || text.trim());

  const fill = (n: { P: number; C: number; F: number }) => { setP(String(r0(n.P))); setC(String(r0(n.C))); setF(String(r0(n.F))); };
  const countLocal = () => {
    const c = countMeal(text, foods);
    if (!c.lines.length) { setMsg({ kind: 'err', text: 'Type what’s in the meal first, one food per line.' }); return; }
    fill(c); setLines(c.lines); keep(c);
    setMsg(c.unknown.length
      ? { kind: 'warn', text: `Counted ${c.lines.length - c.unknown.length} of ${c.lines.length}. Not on the food list: ${c.unknown.join(', ')}. Add those to the numbers below (the label on the package helps).` }
      : { kind: 'good', text: 'Counted from the food list.' });
  };
  const countAi = async () => {
    if (!text.trim()) { setMsg({ kind: 'err', text: 'Type what’s in the meal first.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const e = await estimateMeal(profile, text, name);
      fill(e); setLines(e.lines); keep(e);
      if (!name.trim()) setName(e.name);
      setMsg({ kind: 'good', text: 'Counted by Gemini. Check the amounts look right.' });
    } catch (err) {
      setMsg({ kind: 'err', text: `${(err as Error).message} You can count it from the food list or type the numbers.` });
    } finally { setBusy(false); }
  };
  const edit = (k: string) => {
    const s = saved.find(x => x.key === k); if (!s) return;
    setEditKey(k); setName(s.name); setText(s.lines.join('\n')); setLines(s.lines); keep(s); fill(s); setMsg(null);
  };
  useEffect(() => { if (editFirst) edit(editFirst); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    if (!m || !canSave) return;
    const ls = lines && lines.length ? lines : mealLines(text);
    onSave({ key: editKey ?? newKey(), name: name.trim() || ls[0] || 'My meal', lines: ls.length ? ls : [name.trim()], ...m, ...extra, why: 'Your own meal.' });
  };

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="cm-h" onClose={onClose}>
      <div className="sheet-head">
        <div>
          <h2 id="cm-h">Add your own meal</h2>
          <p className="sub tnum">For {slot.label} · target {r0(t.P)}P · {r0(t.C)}C · {r0(t.F)}F ({fmt(kcalOf(t))} cal)</p>
        </div>
        <button type="button" className="iconbtn" aria-label="Close" onClick={() => ref.current?.close()}>✕</button>
      </div>

      {saved.length > 0 && (
        <div className="field">
          <label htmlFor="cm-saved">Your saved meals</label>
          <select id="cm-saved" value={pick} onChange={e => { setPick(e.target.value); setDelArmed(false); }}>
            <option value="">Pick a saved meal…</option>
            {saved.map(s => <option key={s.key} value={s.key}>{s.name} · {r0(kcalOf(s))} cal</option>)}
          </select>
          {pick && (
            <div className="row3">
              <button type="button" className="btn primary sm" onClick={() => onAdd(pick)}>Use it</button>
              <button type="button" className="btn ghost sm" onClick={() => edit(pick)}>Edit</button>
              <button type="button" className="btn danger sm" onClick={() => {
                if (!delArmed) { setDelArmed(true); return; }
                onDelete(pick); setPick(''); setDelArmed(false); if (editKey === pick) setEditKey(null);
              }}>{delArmed ? 'Sure?' : 'Delete'}</button>
            </div>
          )}
        </div>
      )}

      <div className="sec">
        <h3 className="h">{editKey ? 'Edit meal' : 'New meal'}</h3>
        <div className="field">
          <label htmlFor="cm-name">Name <span className="hint">(optional)</span></label>
          <input id="cm-name" type="text" maxLength={70} value={name} placeholder="e.g. Mom’s chicken burrito bowl" onChange={e => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cm-text">What’s in it?</label>
          <textarea id="cm-text" rows={4} maxLength={600} value={text} placeholder={'One food per line, with amounts:\n6 oz chicken\n1 cup rice\n½ cup black beans'}
            onChange={e => { setText(e.target.value); setLines(null); setExtra({}); }} />
        </div>
        {canAi ? (
          <>
            <button type="button" className="btn pop" onClick={countAi} disabled={busy || !text.trim()}>
              {busy ? <><span className="spin" /> Counting…</> : <><Sparkle /> Count it with Gemini</>}
            </button>
            <button type="button" className="linkbtn" onClick={countLocal} disabled={!text.trim()}>or count it from the built-in food list</button>
          </>
        ) : (
          <button type="button" className="btn ghost" onClick={countLocal} disabled={!text.trim()}>Count it from the food list</button>
        )}
        {msg && <p className={msg.kind === 'err' ? 'err' : `notice ${msg.kind}`} role="status">{msg.text}</p>}

        <div className="grid3">
          <div className="field"><label htmlFor="cm-p">Protein</label><div className="unit"><input id="cm-p" type="number" inputMode="decimal" min={0} value={P} onChange={e => setP(e.target.value)} /><em>g</em></div></div>
          <div className="field"><label htmlFor="cm-c">Carbs</label><div className="unit"><input id="cm-c" type="number" inputMode="decimal" min={0} value={C} onChange={e => setC(e.target.value)} /><em>g</em></div></div>
          <div className="field"><label htmlFor="cm-f">Fat</label><div className="unit"><input id="cm-f" type="number" inputMode="decimal" min={0} value={F} onChange={e => setF(e.target.value)} /><em>g</em></div></div>
        </div>
        {m && <p className="mathline tnum"><b>{fmt(kcalOf(m))} cal.</b> {fitNote(m, t)}</p>}
        <button type="button" className="btn primary wide" onClick={save} disabled={!canSave}>{editKey ? 'Save changes and pick it' : `Save and pick it for ${slot.label}`}</button>
        <p className="fine">Saved meals stay on this phone, and you can use them at any meal.</p>
      </div>
    </dialog>
  );
}
