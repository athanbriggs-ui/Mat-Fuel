// The pantry screen: optional. List what's at home (barcode scan, Gemini from a list or photos, or typing),
// and choose whether meal ideas use only those foods.
import { useMemo, useState } from 'react';
import type { PantryItem, Plan, Profile } from '../types';
import { aiAvailable, readPantryAi, type PantryGuess } from '../lib/ai';
import { CATEGORIES, foodsIn, guessCategory, makeable, pantryId, pantryUse, splitTyped, BASIC_FOODS } from '../lib/pantry';
import { shrinkPhoto } from '../lib/photo';
import { todayIso } from '../lib/schedule';
import { ScanSheet } from './Scanner';
import { Barcode, Camera, Left, Sparkle } from './Icons';

export function PantryView({ items, profile, plan, canAi, onBack, onAdd, onRemove, onClear, onOnly, say }: {
  items: PantryItem[]; profile: Profile; plan: Plan; canAi: boolean;
  onBack: () => void; onAdd: (items: PantryItem[]) => void; onRemove: (id: string) => void; onClear: () => void;
  onOnly: (only: boolean) => void; say: (m: string) => void;
}) {
  const [scan, setScan] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'' | 'text' | 'photo'>('');
  const [err, setErr] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [review, setReview] = useState<(PantryGuess & { keep: boolean })[] | null>(null);
  const [clearArmed, setClearArmed] = useState(false);
  const [filter, setFilter] = useState('');

  const use = useMemo(() => pantryUse(items, true), [items]);
  const meals = useMemo(() => makeable(plan, use).length, [plan, use]);
  const covered = useMemo(() => [...use.have].filter(id => !BASIC_FOODS.has(id)).map(id => plan.foods[id]?.name).filter(Boolean), [use, plan]);
  const only = profile.pantry.only;

  const asItems = (list: PantryGuess[], source: PantryItem['source']): PantryItem[] => list.map(g => ({
    id: pantryId(), name: g.name.slice(0, 60), category: g.category ?? guessCategory(g.name), source, added: todayIso(),
    ...(g.amount ? { amount: g.amount } : {}),
  }));

  const addTyped = async () => {
    const t = text.trim();
    if (!t) return;
    setErr('');
    if (canAi) {
      setBusy('text');
      try {
        const got = await readPantryAi(profile, t, []);
        onAdd(asItems(got, 'gemini'));
        say(`Added ${got.length} food${got.length === 1 ? '' : 's'} to your pantry.`);
        setText(''); setBusy(''); return;
      } catch { /* fall back to the list as typed */ }
      setBusy('');
    }
    const list = splitTyped(t).map(name => ({ name, category: guessCategory(name) }));
    onAdd(asItems(list, 'typed'));
    say(`Added ${list.length} food${list.length === 1 ? '' : 's'} to your pantry.`);
    setText('');
  };

  const readPhotos = async () => {
    if (!photos.length) return;
    setBusy('photo'); setErr('');
    try {
      const images = await Promise.all(photos.slice(0, 4).map(f => shrinkPhoto(f)));
      const got = await readPantryAi(profile, '', images);
      setReview(got.map(g => ({ ...g, keep: true })));
      setPhotos([]);
    } catch (e) {
      setErr((e as Error).message || 'Couldn’t read those photos.');
    } finally { setBusy(''); }
  };

  const groups = CATEGORIES.map(c => ({ ...c, list: items.filter(i => i.category === c.id && (!filter.trim() || i.name.toLowerCase().includes(filter.trim().toLowerCase()))) })).filter(g => g.list.length);

  return (
    <main className="app no-bar pantry">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to the plan" onClick={onBack}><Left /></button>
        <h1>Pantry</h1>
      </div>
      <p className="fine">Optional. List what’s at home and your meal ideas can stick to it. Or skip this: take the plan’s ideas and show them to whoever buys the groceries.</p>

      <section className="psec" aria-labelledby="pn-only">
        <h2 className="h" id="pn-only">Meal ideas</h2>
        <label className="check-row big-check">
          <input type="checkbox" checked={only} onChange={e => onOnly(e.target.checked)} />
          <span><b>Only suggest meals I can make from my pantry</b><span className="hint"> Salt, spices and cooking oil are assumed. Off: ideas use any everyday foods, and ones from your pantry come first.</span></span>
        </label>
        {only && !items.length && <p className="notice warn">Your pantry is empty, so you’ll get regular ideas until you add foods.</p>}
        {items.length > 0 && (
          <p className="fine tnum">
            {meals} of the {Object.keys(plan.options).length} built-in meals can be made from your pantry
            {covered.length ? <> · it has the plan’s {covered.slice(0, 8).join(', ')}{covered.length > 8 ? ` and ${covered.length - 8} more` : ''}</> : null}.
            {canAi ? ' With AI ideas on, Gemini builds meals from everything listed.' : ''}
          </p>
        )}
      </section>

      <section className="psec" aria-labelledby="pn-add">
        <h2 className="h" id="pn-add">Add food</h2>
        {aiAvailable()
          ? <button type="button" className="btn primary wide" onClick={() => setScan(true)}><Barcode /> Scan a barcode</button>
          : <p className="fine">Barcode scanning needs the team server (it looks foods up in USDA’s list and Open Food Facts). Type your foods below instead.</p>}

        <div className="field">
          <label htmlFor="pantry-text">Type what you have <span className="hint">(one per line or separated by commas)</span></label>
          <textarea id="pantry-text" rows={4} maxLength={3000} value={text} onChange={e => setText(e.target.value)}
            placeholder={'chicken breast, eggs, rice\n2 boxes of pasta\nbananas, peanut butter'} />
        </div>
        <button type="button" className="btn ghost" disabled={!text.trim() || !!busy} onClick={addTyped}>
          {busy === 'text' ? <><span className="spin" /> Sorting it…</> : canAi ? <><Sparkle /> Add with Gemini</> : 'Add to pantry'}
        </button>

        <div className="photo-box">
          <span className="lbl"><Camera width={18} height={18} /> Snap your shelves</span>
          {canAi ? (
            <>
              <p className="fine">Take photos of your pantry, fridge or freezer (up to 4) and Gemini lists the foods it sees. You check the list before anything is added. Photos go to Google Gemini through your team’s server and aren’t saved. Only food in the picture, please: no people.</p>
              <label className="btn ghost file-btn">
                <input type="file" accept="image/*" capture="environment" multiple onChange={e => { setPhotos(Array.from(e.target.files ?? []).slice(0, 4)); setErr(''); setReview(null); e.currentTarget.value = ''; }} />
                {photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''} ready · change` : 'Take or choose photos'}
              </label>
              {photos.length > 0 && (
                <button type="button" className="btn primary" disabled={!!busy} onClick={readPhotos}>
                  {busy === 'photo' ? <><span className="spin" /> Gemini is looking…</> : <><Sparkle /> Find the foods</>}
                </button>
              )}
            </>
          ) : (
            <p className="fine">Photo scanning uses Gemini, so it needs AI meal ideas turned on in Profile (18+ and the team code).</p>
          )}
        </div>
        {err && <p className="err" role="alert">{err}</p>}

        {review && (
          <div className="review" role="group" aria-labelledby="rv-h">
            <h3 id="rv-h" className="lbl">Gemini found {review.length} food{review.length === 1 ? '' : 's'}. Uncheck anything that’s wrong.</h3>
            <ul className="review-list">
              {review.map((g, i) => (
                <li key={`${g.name}${i}`}>
                  <label className="check-row">
                    <input type="checkbox" checked={g.keep} onChange={e => setReview(r => r!.map((x, j) => (j === i ? { ...x, keep: e.target.checked } : x)))} />
                    <span>{g.name}{g.amount ? <span className="sub"> · {g.amount}</span> : null}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="row2">
              <button type="button" className="btn ghost" onClick={() => setReview(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={!review.some(g => g.keep)} onClick={() => {
                const keep = review.filter(g => g.keep);
                onAdd(asItems(keep, 'gemini')); setReview(null);
                say(`Added ${keep.length} food${keep.length === 1 ? '' : 's'} to your pantry.`);
              }}>Add {review.filter(g => g.keep).length}</button>
            </div>
          </div>
        )}
      </section>

      <section className="psec" aria-labelledby="pn-list">
        <h2 className="h" id="pn-list">In your pantry · {items.length}</h2>
        {!items.length && <p className="fine">Nothing yet.</p>}
        {items.length > 12 && (
          <input type="search" aria-label="Find in your pantry" placeholder="Find…" value={filter} onChange={e => setFilter(e.target.value)} />
        )}
        {groups.map(g => (
          <div key={g.id} className="pgroup">
            <h3 className="pg-h">{g.label} <span className="tnum">{g.list.length}</span></h3>
            <ul className="plist">
              {g.list.map(it => (
                <li key={it.id}>
                  <span className="pl-main">
                    <span className="pl-name">{it.name}{it.amount ? <span className="sub"> · {it.amount}</span> : null}{foodsIn(it.name).some(f => !BASIC_FOODS.has(f)) ? <span className="pl-plan" title="Used by the plan’s built-in meals"> · in the plan</span> : null}</span>
                    {(it.brand || it.label) && (
                      <span className="pl-sub tnum">{[it.brand, it.label ? `${it.serving ? `per ${it.serving}: ` : ''}${it.label.kcal} cal · ${it.label.P}P ${it.label.C}C ${it.label.F}F` : ''].filter(Boolean).join(' · ')}</span>
                    )}
                  </span>
                  <button type="button" className="xbtn" aria-label={`Remove ${it.name}`} onClick={() => onRemove(it.id)}>×</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {items.length > 0 && (
          <>
            <button type="button" className="btn danger" onClick={() => { if (clearArmed) { onClear(); setClearArmed(false); } else setClearArmed(true); }}>
              {clearArmed ? 'Tap again to empty the pantry' : 'Empty the pantry'}
            </button>
            {clearArmed && <button type="button" className="linkbtn" onClick={() => setClearArmed(false)}>Keep it</button>}
          </>
        )}
      </section>

      {scan && <ScanSheet onClose={() => setScan(false)} onAdd={it => onAdd([it])} />}
    </main>
  );
}
