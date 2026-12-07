import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ShownOption } from '../types';
import { weightText } from '../lib/calc';
import { seasoningsFor } from '../lib/season';
import { Check, Left, Right } from './Icons';

const r0 = (n: number) => Math.round(n);

function OptionCard({ o, on, onPick, seasonId, onSeason }: {
  o: ShownOption; on: boolean; onPick: () => void; seasonId?: string; onSeason?: (id: string) => void;
}) {
  const m = o.macros;
  const id = useId();
  const list = seasoningsFor(o);
  const chosen = list.find(x => x.id === seasonId);
  // the seasoning picker sits inside the card: its taps and keys shouldn't pick the card
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <div role="button" tabIndex={0} className="opt" aria-pressed={on} onClick={onPick} aria-describedby={`${id}-i ${id}-w`}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } }}
      aria-label={`${o.name}: ${r0(m.P)} g protein, ${r0(m.C)} g carbs, ${r0(m.F)} g fat, ${r0(m.kcal)} calories${on ? ', picked' : ''}`}>
      <span className="opt-top">
        <span className="opt-name">{o.name}</span>
        <span className="check"><Check /></span>
      </span>
      {(o.source !== 'library' || o.pantry) && (
        <span className="opt-src">
          {o.source !== 'library' && <span className={`pill ${o.source}`}>{o.source === 'ai' ? 'AI idea' : 'My meal'}</span>}
          {o.pantry && <span className="pill pantry">From your pantry</span>}
        </span>
      )}
      <span className="mchips">
        <span className="mchip m-protein"><i className="mdot" />P {r0(m.P)}</span>
        <span className="mchip m-carbs"><i className="mdot" />C {r0(m.C)}</span>
        <span className="mchip m-fat"><i className="mdot" />F {r0(m.F)}</span>
        <span className="mchip kcal">{r0(m.kcal)} cal</span>
      </span>
      <ul className="ings" id={`${id}-i`}>{o.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {o.grams ? <span className="opt-weight tnum">Total weight <b>{weightText(o.grams)}</b></span> : null}
      {onSeason && (
        <span className="season" onClick={stop} onKeyDown={stop}>
          <label htmlFor={`${id}-s`}>Seasoning</label>
          <select id={`${id}-s`} value={chosen?.id ?? ''} onChange={e => onSeason(e.target.value)}>
            <option value="">Plain, or pick a flavor…</option>
            {list.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {chosen && <span className="season-mix">{chosen.mix}. Adds almost no calories.</span>}
        </span>
      )}
      <p className="opt-why" id={`${id}-w`}><b>Why it works:</b> {o.why}</p>
    </div>
  );
}

/**
 * Native swipe carousel (scroll-snap). Picking a card never moves it; it re-centers only when it first
 * mounts (page load, tab switch) or when its cards are swapped (resetKey changes).
 */
export function Carousel({ options, selected, onPick, label, resetKey, season, onSeason }: {
  options: ShownOption[]; selected?: string; onPick: (key: string) => void; label: string; resetKey: string;
  season?: Record<string, string>; onSeason?: (key: string, id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const selRef = useRef(selected);
  selRef.current = selected;

  const centerOn = useCallback((i: number, smooth: boolean) => {
    const sc = ref.current, card = sc?.children[i] as HTMLElement | undefined;
    if (!sc || !card) return;
    const a = sc.getBoundingClientRect(), b = card.getBoundingClientRect();
    const left = sc.scrollLeft + (b.left + b.width / 2) - (a.left + a.width / 2);
    sc.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
  }, []);

  useLayoutEffect(() => {
    const i = Math.max(0, options.findIndex(o => o.key === selRef.current));
    centerOn(i, false);
    setActive(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const onScroll = useRef(0);
  useEffect(() => {
    const sc = ref.current;
    if (!sc) return;
    const handle = () => {
      cancelAnimationFrame(onScroll.current);
      onScroll.current = requestAnimationFrame(() => {
        const mid = sc.getBoundingClientRect().left + sc.clientWidth / 2;
        let best = 0, dist = Infinity;
        Array.from(sc.children).forEach((c, i) => {
          const r = c.getBoundingClientRect();
          const d = Math.abs(r.left + r.width / 2 - mid);
          if (d < dist) { dist = d; best = i; }
        });
        setActive(best);
      });
    };
    sc.addEventListener('scroll', handle, { passive: true });
    return () => { sc.removeEventListener('scroll', handle); cancelAnimationFrame(onScroll.current); };
  }, []);

  const n = options.length;
  const at = Math.min(active, Math.max(0, n - 1));
  return (
    <div className="cwrap">
      <div className="carousel" ref={ref} role="group" aria-roledescription="carousel" aria-label={label}>
        {options.map(o => <OptionCard key={o.key} o={o} on={o.key === selected} onPick={() => onPick(o.key)}
          seasonId={season?.[o.key]} onSeason={onSeason && (id => onSeason(o.key, id))} />)}
      </div>
      {n > 1 && (
        <div className="cnav">
          <button type="button" className="iconbtn arrow" aria-label="Previous option" disabled={at === 0} onClick={() => centerOn(at - 1, true)}><Left /></button>
          <span className="dots" aria-hidden="true">{options.map((o, i) => <i key={o.key} className={i === at ? 'on' : ''} />)}</span>
          <span className="count tnum">{at + 1} / {n}</span>
          <button type="button" className="iconbtn arrow" aria-label="Next option" disabled={at >= n - 1} onClick={() => centerOn(at + 1, true)}><Right /></button>
        </div>
      )}
    </div>
  );
}
