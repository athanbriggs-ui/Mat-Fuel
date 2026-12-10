// The pantry screen: optional. List what's at home (barcode scan, Gemini from a list or photos, or typing),
// and choose whether meal ideas use only those foods.
import { useMemo, useState, type ReactNode } from 'react';
import type { Label, PantryItem, Plan, Profile } from '../types';
import { aiAvailable, readPantryAi, type PantryGuess } from '../lib/ai';
import { CATEGORIES, foodsIn, guessCategory, makeable, pantryId, pantryUse, servingGrams, splitTyped, BASIC_FOODS } from '../lib/pantry';
import { shrinkPhoto } from '../lib/photo';
import { todayIso } from '../lib/schedule';
import { ScanSheet } from './Scanner';
import { Barcode, Camera, Left, Sparkle } from './Icons';

export function PantryView({ items, profile, plan, canAi, onBack, head, onAdd, onRemove, onClear, onOnly, say, used = {}, onLabel, onOut }: {
  items: PantryItem[]; profile: Profile; plan: Plan; canAi: boolean;
  used?: Record<string, string>; onLabel?: (id: string, serving: string, label: Label | null) => void;
  onBack?: () => void; head?: ReactNode;   // inside the Meals tab: its header instead of a back button
  onAdd: (items: PantryItem[]) => void; onRemove: (id: string) => void; onClear: () => void; onOut?: (id: string, out: boolean) => void;
  onOnly: (only: boolean) => void; say: (m: string) => void;
}) {
  const [armed, setArmed] = useState('');   // the item whose × was tapped once (tap "Remove?" to confirm)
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
    <main className={`app pantry${head ? ' tabbed' : ' no-bar'}`}>
      {head ?? (
        <div className="pnav top">
          <button type="button" className="iconbtn" aria-label="Back to the plan" onClick={onBack}><Left /></button>
          <h1>Pantry</h1>
        </div>
      )}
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
            <p className="fine">Photo scanning uses Gemini, so it needs AI meal ideas turned on in Profile (18+).</p>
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
                <li key={it.id} className={it.out ? 'out' : undefined}>
                  <span className="pl-main">
                    <span className="pl-name">{it.out && <span className="st-tag">Out</span>} {it.name}{it.amount ? <span className="sub"> · {it.amount}</span> : null}{foodsIn(it.name).some(f => !BASIC_FOODS.has(f)) ? <span className="pl-plan" title="Used by the plan’s built-in meals"> · in the plan</span> : null}</span>
                    {(it.brand || it.label) && (
                      <span className="pl-sub tnum">{[it.brand, it.label ? `${it.serving ? `per ${it.serving}: ` : ''}${it.label.kcal} cal · ${it.label.P}P ${it.label.C}C ${it.label.F}F${it.label.fiber != null ? ` · ${it.label.fiber} g fiber` : ''}${it.label.Na != null ? ` · ${it.label.Na} mg sodium` : ''}` : ''].filter(Boolean).join(' · ')}</span>
                    )}
                    {Object.entries(used).filter(([, pid]) => pid === it.id).map(([fid]) => (
                      <span key={fid} className="pl-uses">Your meals use this label for {plan.foods[fid]?.name ?? fid}</span>
                    ))}
                    {onLabel && foodsIn(it.name).some(f => !BASIC_FOODS.has(f)) && <LabelEditor item={it} onSave={(sv, l) => onLabel(it.id, sv, l)} />}
                  </span>
                  <span className="pl-acts">
                    {onOut && <button type="button" className="btn ghost sm" aria-pressed={!!it.out} onClick={() => onOut(it.id, !it.out)}>{it.out ? 'Back in stock' : 'Out of stock'}</button>}
                    {armed === it.id
                      ? <button type="button" className="btn danger sm" onClick={() => { onRemove(it.id); setArmed(''); }}>Remove?</button>
                      : <button type="button" className="xbtn" aria-label={`Remove ${it.name}`} onClick={() => setArmed(it.id)}>×</button>}
                  </span>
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

/** Type the Nutrition Facts from the package, so meals with this food use its real numbers. */
function LabelEditor({ item, onSave }: { item: PantryItem; onSave: (serving: string, label: Label | null) => void }) {
  const l = item.label;
  const g0 = servingGrams(item);
  const [v, setV] = useState({
    grams: g0 ? String(+g0.toFixed(1)) : '', kcal: l ? String(l.kcal) : '', P: l ? String(l.P) : '', C: l ? String(l.C) : '', F: l ? String(l.F) : '',
    fiber: l?.fiber != null ? String(l.fiber) : '', Na: l?.Na != null ? String(l.Na) : '',
  });
  const [open, setOpen] = useState(false);
  const num = (s: string, hi: number) => s.trim() !== '' && Number.isFinite(+s) && +s >= 0 && +s <= hi;
  const ok = num(v.grams, 2000) && +v.grams > 0 && num(v.P, 200) && num(v.C, 300) && num(v.F, 150) && (v.kcal.trim() === '' || num(v.kcal, 3000))
    && (v.fiber.trim() === '' || num(v.fiber, 100)) && (v.Na.trim() === '' || num(v.Na, 10000));
  const field = (k: keyof typeof v, label: string, unit: string) => (
    <label className="lab-f"><span>{label}</span>
      <input type="text" inputMode="decimal" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} aria-label={`${label} (${unit})`} />
      <i>{unit}</i>
    </label>
  );
  const save = () => {
    if (!ok) return;
    const P = +v.P, C = +v.C, F = +v.F;
    setOpen(false);
    onSave(`${+v.grams} g`, {
      P, C, F, kcal: v.kcal.trim() ? Math.round(+v.kcal) : Math.round(4 * P + 4 * C + 9 * F), grams: +v.grams,
      ...(v.fiber.trim() ? { fiber: +v.fiber } : {}), ...(v.Na.trim() ? { Na: Math.round(+v.Na) } : {}),
    });
  };
  return (
    <details className="lab-edit" open={open} onToggle={e => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{l ? 'Edit label numbers' : 'Add label numbers (your brand)'}</summary>
      <p className="fine">Copy them from the Nutrition Facts on the package, for one serving (drinks: the serving in ml). Meals with this food then use your brand’s numbers.</p>
      <div className="lab-grid">
        {field('grams', 'Serving size', 'g')}
        {field('kcal', 'Calories', 'cal')}
        {field('P', 'Protein', 'g')}
        {field('C', 'Total carbs', 'g')}
        {field('F', 'Total fat', 'g')}
        {field('fiber', 'Fiber', 'g')}
        {field('Na', 'Sodium', 'mg')}
      </div>
      <div className="row2">
        {l && <button type="button" className="btn ghost sm" onClick={() => onSave(item.serving ?? '', null)}>Remove label</button>}
        <button type="button" className="btn primary sm" disabled={!ok} onClick={save}>Save label</button>
      </div>
    </details>
  );
}
