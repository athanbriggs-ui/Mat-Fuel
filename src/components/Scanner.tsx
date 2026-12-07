// Scan a food's barcode with the camera (or type the number under it), look it up in USDA's food list or Open Food Facts,
// and add it to the pantry (stays open for the next item), or hand it to the food log (onFound: closes once it's found).
import { useEffect, useRef, useState } from 'react';
import type { PantryCategory, PantryItem } from '../types';
import { lookupBarcode, type BarcodeFood } from '../lib/ai';
import { makeReader } from '../lib/barcode';
import { CATEGORIES, guessCategory, pantryId, validBarcode } from '../lib/pantry';
import { todayIso } from '../lib/schedule';

type Step = { s: 'scan' } | { s: 'looking'; code: string } | { s: 'found'; code: string; food: BarcodeFood } | { s: 'missing'; code: string } | { s: 'error'; code: string; msg: string };

export function ScanSheet({ onClose, onAdd, onFound }: { onClose: () => void; onAdd?: (item: PantryItem) => void; onFound?: (food: BarcodeFood) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [step, setStep] = useState<Step>({ s: 'scan' });
  const [cam, setCam] = useState<'starting' | 'on' | 'off'>('starting');
  const [camMsg, setCamMsg] = useState('');
  const [typed, setTyped] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState<PantryCategory>('other');
  const [added, setAdded] = useState<string[]>([]);

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);

  // camera on while scanning; off while a result is showing or when the sheet closes
  const scanning = step.s === 'scan';
  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null, timer = 0, stop = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCam('off'); setCamMsg('This browser can’t use the camera here. Type the numbers under the barcode instead.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stop) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = video.current!;
        v.srcObject = stream;
        await v.play().catch(() => {});
        setCam('on');
        const reader = await makeReader();
        const tick = async () => {
          if (stop) return;
          const code = await reader.read(v).catch(() => null);
          if (stop) return;
          if (code) { navigator.vibrate?.(40); void look(code); return; }
          timer = window.setTimeout(tick, reader.kind === 'native' ? 150 : 250);
        };
        void tick();
      } catch (e) {
        setCam('off');
        const n = (e as DOMException)?.name;
        setCamMsg(n === 'NotAllowedError' ? 'Camera permission is off. Allow it in your browser settings, or type the numbers under the barcode.'
          : n === 'NotFoundError' ? 'No camera found. Type the numbers under the barcode instead.'
          : 'The camera didn’t start. Type the numbers under the barcode instead.');
      }
    })();
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  const look = async (code: string) => {
    setStep({ s: 'looking', code });
    try {
      const food = await lookupBarcode(code);
      if (onFound) {
        if (food?.label) { onFound(food); ref.current?.close(); return; }
        setStep(food ? { s: 'error', code, msg: `${food.name} has no nutrition numbers listed.` } : { s: 'missing', code });
        return;
      }
      if (food) {
        setName(food.name); setAmount(''); setCat(guessCategory(food.name));
        setStep({ s: 'found', code, food });
      } else {
        setName(''); setAmount(''); setCat('other');
        setStep({ s: 'missing', code });
      }
    } catch (e) {
      setStep({ s: 'error', code, msg: (e as Error).message });
    }
  };
  const typedCode = typed.replace(/\D/g, '');
  const typedOk = validBarcode(typedCode);

  const add = (food?: BarcodeFood, code?: string) => {
    const n = name.trim();
    if (!n || !onAdd) return;
    onAdd({
      id: pantryId(), name: n.slice(0, 60), category: cat === 'other' ? guessCategory(n) : cat, source: food ? 'scan' : 'typed', added: todayIso(),
      ...(amount.trim() ? { amount: amount.trim().slice(0, 30) } : {}),
      ...(code ? { upc: code } : {}),
      ...(food?.brand ? { brand: food.brand } : {}),
      ...(food?.serving ? { serving: food.serving } : {}),
      ...(food?.label ? { label: food.label } : {}),
    });
    setAdded(a => [...a, n]);
    setTyped('');
    setStep({ s: 'scan' });
  };

  const nameFields = (
    <>
      <div className="field">
        <label htmlFor="scan-name">Name</label>
        <input id="scan-name" type="text" maxLength={60} value={name} onChange={e => { setName(e.target.value); }} />
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor="scan-amount">How much <span className="hint">(optional)</span></label>
          <input id="scan-amount" type="text" maxLength={30} placeholder="e.g. 2 boxes" value={amount} onChange={e => setAmount(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="scan-cat">Kind</label>
          <select id="scan-cat" value={cat} onChange={e => setCat(e.target.value as PantryCategory)}>
            {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
      </div>
    </>
  );

  return (
    <dialog ref={ref} className="sheet scan" aria-labelledby="scan-h" onClose={onClose}>
      <div className="sheet-head">
        <div>
          <h2 id="scan-h">{onFound ? 'Scan what you ate' : 'Scan a barcode'}</h2>
          <p className="sub">Looks the food up in USDA’s FoodData Central, then Open Food Facts.</p>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>Done</button>
      </div>
      {added.length > 0 && <p className="notice good" role="status">Added {added.length === 1 ? added[0] : `${added.length} foods`}. Scan the next one, or tap Done.</p>}

      {scanning && (
        <>
          <div className={`viewfinder${cam === 'on' ? ' live' : ''}`} hidden={cam === 'off'}>
            <video ref={video} muted playsInline aria-label="Camera view" />
            <span className="aim" aria-hidden="true" />
            {cam === 'starting' && <span className="vf-msg"><span className="spin" /> Starting the camera…</span>}
          </div>
          {cam === 'on' && <p className="fine">Hold the barcode inside the box, about a hand’s length away.</p>}
          {cam === 'off' && <p className="notice warn">{camMsg}</p>}
          <form className="wrow" onSubmit={e => { e.preventDefault(); if (typedOk) void look(typedCode); }}>
            <div className="field">
              <label htmlFor="scan-code">Or type the numbers under the barcode</label>
              <input id="scan-code" type="text" inputMode="numeric" autoComplete="off" maxLength={18} value={typed} onChange={e => setTyped(e.target.value)} placeholder="e.g. 0 78742 35186 5" />
            </div>
            <button type="submit" className="btn primary" disabled={!typedOk}>Look up</button>
          </form>
          {typedCode.length >= 8 && !typedOk && <p className="hint">Check the numbers: that isn’t a complete barcode yet.</p>}
        </>
      )}

      {step.s === 'looking' && <p className="notice" role="status"><span className="spin" /> Looking up {step.code}…</p>}

      {step.s === 'found' && (
        <div className="scan-result">
          <p className="scan-food"><b>{step.food.name}</b>{step.food.brand ? <span className="sub"> · {step.food.brand}</span> : null}</p>
          {step.food.label
            ? <p className="fine tnum">Per {step.food.serving || 'serving'}: {step.food.label.kcal} cal · {step.food.label.P} g protein · {step.food.label.C} g carbs · {step.food.label.F} g fat{step.food.label.fiber != null ? ` · ${step.food.label.fiber} g fiber` : ''}{step.food.label.Na != null ? ` · ${step.food.label.Na} mg sodium` : ''}</p>
            : <p className="fine">No nutrition numbers listed for this one.</p>}
          {step.food.source && <p className="fine">From {step.food.source}.</p>}
          {nameFields}
          <div className="row2">
            <button type="button" className="btn ghost" onClick={() => setStep({ s: 'scan' })}>Skip it</button>
            <button type="button" className="btn primary" disabled={!name.trim()} onClick={() => add(step.food, step.code)}>Add to pantry</button>
          </div>
        </div>
      )}

      {onFound && (step.s === 'missing' || step.s === 'error') && (
        <div className="scan-result">
          <p className={step.s === 'error' ? 'err' : 'notice warn'} role="alert">
            {step.s === 'error' ? `${step.msg} ` : `USDA and Open Food Facts don’t have ${step.code}. `}Search for it by name, or type the numbers from the label.
          </p>
          <div className="row2">
            <button type="button" className="btn ghost" onClick={() => setStep({ s: 'scan' })}>Scan again</button>
            <button type="button" className="btn primary" onClick={() => ref.current?.close()}>Back to logging</button>
          </div>
        </div>
      )}

      {!onFound && (step.s === 'missing' || step.s === 'error') && (
        <div className="scan-result">
          <p className={step.s === 'error' ? 'err' : 'notice warn'} role="alert">
            {step.s === 'error' ? `${step.msg} ` : `USDA and Open Food Facts don’t have ${step.code}. `}Add it by name instead:
          </p>
          {nameFields}
          <div className="row2">
            <button type="button" className="btn ghost" onClick={() => setStep({ s: 'scan' })}>Scan again</button>
            <button type="button" className="btn primary" disabled={!name.trim()} onClick={() => add(undefined, step.code)}>Add to pantry</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
