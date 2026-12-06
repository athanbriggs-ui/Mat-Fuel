// Log a weigh-in for the day. The newest one becomes "weight now" and the plan follows it.
import { useEffect, useState } from 'react';
import { niceDate } from '../lib/schedule';
import { one, weekChange } from '../lib/weights';

const toGoal = (w: number, goal: number) => (w === goal ? 'at your goal' : `${one(Math.abs(w - goal))} lb ${w > goal ? 'to go' : 'under your goal'}`);

export function Spark({ weights }: { weights: Record<string, number> }) {
  const pts = Object.entries(weights).sort(([a], [b]) => a.localeCompare(b)).slice(-14);
  if (pts.length < 2) return null;
  const vs = pts.map(([, v]) => v), lo = Math.min(...vs), hi = Math.max(...vs), span = Math.max(hi - lo, 1);
  const W = 280, H = 56, x = (i: number) => 6 + (i * (W - 12)) / (pts.length - 1), y = (v: number) => 8 + ((hi - v) * (H - 16)) / span;
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Last ${pts.length} weigh-ins, from ${vs[0]} to ${vs.at(-1)} lb`}>
      <polyline points={pts.map(([, v], i) => `${x(i)},${y(v)}`).join(' ')} />
      {pts.map(([d, v], i) => <circle key={d} cx={x(i)} cy={y(v)} r={i === pts.length - 1 ? 4 : 2.5} />)}
    </svg>
  );
}

export function WeightCard({ date, today, weights, goal, onSave }: {
  date: string; today: string; weights: Record<string, number>; goal: number; onSave: (lb: number | null) => void;
}) {
  const saved = weights[date];
  const [v, setV] = useState(saved != null ? String(saved) : '');
  useEffect(() => { setV(saved != null ? String(saved) : ''); }, [date, saved]);
  const n = Number(v), ok = v.trim() !== '' && Number.isFinite(n) && n >= 70 && n <= 350;
  const ch = weekChange(weights);
  const label = date === today ? 'Today’s weight' : `Weight on ${niceDate(date)}`;
  return (
    <section className="sec wlog" aria-labelledby="wlog-h">
      <h2 className="h" id="wlog-h">Weight log</h2>
      <form className="wrow" onSubmit={e => { e.preventDefault(); if (ok) onSave(n); }}>
        <div className="field">
          <label htmlFor="wlog-in">{label}</label>
          <div className="unit"><input id="wlog-in" type="number" inputMode="decimal" step={0.1} min={70} max={350} placeholder="lb" value={v} onChange={e => setV(e.target.value)} /><em>lb</em></div>
        </div>
        <button type="submit" className="btn primary" disabled={!ok || n === saved}>{saved != null ? 'Update' : 'Save'}</button>
      </form>
      {saved != null && <button type="button" className="linkbtn" onClick={() => onSave(null)}>Remove this weigh-in</button>}
      <Spark weights={weights} />
      {ch && (
        <p className={`fine tnum${ch.lb < 0 && -ch.pctPerWeek > 1.5 ? ' warnline' : ''}`}>
          {ch.lb === 0 ? 'Same as' : ch.lb < 0 ? `Down ${-ch.lb} lb since` : `Up ${ch.lb} lb since`} {niceDate(ch.from)}
          {goal ? ` · ${toGoal(weights[ch.to], goal)}` : ''}
          {ch.lb < 0 && -ch.pctPerWeek > 1.5 ? '. That’s faster than 1.5% of your weight a week. Some drop right before a weigh-in is the low-fiber swap; if it keeps going, eat your full plan and talk to your coach.' : ''}
        </p>
      )}
      <p className="fine">Weigh in at the same time each day (morning, after the bathroom) so the numbers compare.</p>
    </section>
  );
}
