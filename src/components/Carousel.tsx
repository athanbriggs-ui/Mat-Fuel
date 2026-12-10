import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ShownOption } from '../types';
import { weightText } from '../lib/calc';
import { seasoningsFor } from '../lib/season';
import { Check, Left, Right } from './Icons';

const r0 = (n: number) => Math.round(n);
const r1 = (n: number) => String(Math.round(n * 10) / 10);
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** One meal idea. Two separate buttons: plan it (for later) and ate this (counts now). */
function OptionCard({ o, on, ate, canEat, onPlan, onAte, seasonId, onSeason, saved, onSave }: {
  o: ShownOption; on: boolean; ate: boolean; canEat: boolean; onPlan: () => void; onAte: () => void; seasonId?: string; onSeason?: (id: string) => void;
  saved?: boolean; onSave?: () => void;
}) {
  const m = o.macros;
  const id = useId();
  const list = seasoningsFor(o);
  const chosen = list.find(x => x.id === seasonId);
  const state = on && ate ? 'Eaten' : on ? 'Planned' : '';
  return (
    <div className={`opt${on ? ' on' : ''}${on && ate ? ' ate' : ''}`} role="group" aria-labelledby={`${id}-n`} aria-describedby={`${id}-i ${id}-w`}>
      <span className="opt-top">
        <span className="opt-name" id={`${id}-n`}>{o.name}</span>
        {state && <span className="opt-state"><Check />{state}</span>}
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
      {o.grams ? <span className="opt-weight tnum">Total weight <b>{weightText(o.grams)}</b></span> : null}
      <details className="opt-more opt-ings">
        <summary>What’s in it and how to make it <span className="tnum">· {o.lines.length} {o.lines.length === 1 ? 'food' : 'foods'}</span></summary>
        <ul className="ings" id={`${id}-i`}>{o.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
        {o.detail?.some(d => d.brand) && (
          <span className="opt-brand">Uses your {[...new Set(o.detail.filter(d => d.brand).map(d => d.brand))].join(', ')} label</span>
        )}
        <p className="opt-why" id={`${id}-w`}><b>Why it works:</b> {o.why}</p>
        {onSeason && (
          <span className="season">
            <label htmlFor={`${id}-s`}>Seasoning</label>
            <select id={`${id}-s`} value={chosen?.id ?? ''} onChange={e => onSeason(e.target.value)}>
              <option value="">Plain, or pick a flavor…</option>
              {list.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            {chosen && <span className="season-mix">{chosen.mix}. Adds almost no calories.</span>}
          </span>
        )}
      </details>
      <details className="opt-more">
        <summary>Nutrition details{o.fiber != null || o.Na != null ? <span className="tnum"> · fiber {r1(o.fiber ?? 0)} g · sodium {fmt(o.Na ?? 0)} mg</span> : null}</summary>
        <dl className="nut tnum">
          <div><dt>Calories</dt><dd>{r0(m.kcal)}</dd></div>
          <div><dt>Protein</dt><dd>{r1(m.P)} g</dd></div>
          <div><dt>Carbs</dt><dd>{r1(m.C)} g</dd></div>
          <div><dt>Fat</dt><dd>{r1(m.F)} g</dd></div>
          <div><dt>Fiber</dt><dd>{o.fiber != null ? `${r1(o.fiber)} g` : 'not known'}</dd></div>
          <div><dt>Sodium</dt><dd>{o.Na != null ? `${fmt(o.Na)} mg` : 'not known'}</dd></div>
          {o.grams ? <div className="wide"><dt>Weight</dt><dd>{weightText(o.grams)}</dd></div> : null}
        </dl>
        {o.detail && o.detail.length > 0 && (
          <ul className="nut-items">
            {o.detail.map((d, i) => (
              <li key={i}>
                <span className="ni-name">{d.line}{d.brand ? <span className="sub"> · your {d.brand}</span> : null}</span>
                <span className="ni-nums tnum">{o.estimated != null ? (d.fiber == null && d.Na == null ? 'not on the food list, so not counted here' : `fiber ${r1(d.fiber ?? 0)} g · sodium ${fmt(d.Na ?? 0)} mg`) : <>{r0(4 * d.P + 4 * d.C + 9 * d.F)} cal · {r1(d.P)}P {r1(d.C)}C {r1(d.F)}F{d.fiber != null ? ` · fiber ${r1(d.fiber)} g` : ''}{d.Na != null ? ` · sodium ${fmt(d.Na)} mg` : ''}</>}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="fine">{o.estimated != null ? `Fiber and sodium counted from the app’s food list${o.estimated ? `; ${o.estimated} item${o.estimated > 1 ? 's' : ''} not on it ${o.estimated > 1 ? 'aren’t' : 'isn’t'} included` : ''}. ` : ''}{o.source === 'library' ? 'Built-in foods use typical US label values, cooked without added salt; your pantry’s labels replace them.' : 'Estimated by Gemini or from what you typed.'} Seasoning adds a little sodium if it has salt or soy sauce.</p>
      </details>
      <span className={`opt-acts${canEat ? '' : ' two'}`}>
        <button type="button" className={`btn ${on && !ate ? 'pop' : 'ghost'} sm`} aria-pressed={on && !ate} onClick={onPlan}
          aria-label={on && !ate ? `Planned: ${o.name}. Tap to un-plan` : `Plan it: ${o.name}`}>{on && !ate ? 'Planned' : 'Plan it'}</button>
        {canEat && (
          <button type="button" className={`btn ${on && ate ? 'primary' : 'ghost'} sm`} aria-pressed={on && ate} onClick={onAte}
            aria-label={on && ate ? `Ate this: ${o.name}. Tap to undo` : `Ate this: ${o.name}`}><Check />Ate this</button>
        )}
        {onSave && (
          <button type="button" className="btn ghost sm" disabled={saved} onClick={onSave}
            aria-label={saved ? `${o.name} is in My meals` : `Save ${o.name} to My meals`}>{saved ? 'Saved' : 'Save'}</button>
        )}
      </span>
    </div>
  );
}

/**
 * Native swipe carousel (scroll-snap). Planning a card never moves it; it re-centers only when it first
 * mounts (page load, tab switch) or when its cards are swapped (resetKey changes).
 */
export function Carousel({ options, selected, ate = false, canEat = true, onPlan, onAte, label, resetKey, season, onSeason, isSaved, onSave }: {
  options: ShownOption[]; selected?: string; ate?: boolean; canEat?: boolean; onPlan: (key: string) => void; onAte: (key: string) => void; label: string; resetKey: string;
  season?: Record<string, string>; onSeason?: (key: string, id: string) => void;
  isSaved?: (o: ShownOption) => boolean; onSave?: (o: ShownOption) => void;   // keep an idea in My meals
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
        {options.map(o => <OptionCard key={o.key} o={o} on={o.key === selected} ate={ate} canEat={canEat} onPlan={() => onPlan(o.key)} onAte={() => onAte(o.key)}
          seasonId={season?.[o.key]} onSeason={onSeason && (id => onSeason(o.key, id))}
          saved={o.source === 'mine' || !!isSaved?.(o)} onSave={onSave && (() => onSave(o))} />)}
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
