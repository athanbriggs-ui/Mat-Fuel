// The coach's page (open the app at …/#coach): every wrestler who turned on sharing, with weights, goals,
// logged meals and water, and flags worth a look; and the team schedule, which the coach can change for everyone.
// Needs the coach code from the team server.
import { useEffect, useMemo, useState } from 'react';
import { fetchTeam, removeWrestler, shareAvailable, type CoachRow } from '../lib/share';
import { review, sortReviews, toCsv, type Review } from '../lib/coach';
import { KIND_SHORT, niceDate, todayIso, daysBetween } from '../lib/schedule';
import { fmt } from '../lib/calc';
import { LENIENCY } from '../lib/leniency';
import { Spark } from './WeightLog';
import { Left } from './Icons';
import { CoachSchedule } from './CoachSchedule';
import type { TeamSched } from '../lib/teamsched';

const KEY = 'matfuel.coach';
const savedCode = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const time = (iso: string) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function CoachView({ onExit, team, onTeam }: { onExit: () => void; team: TeamSched | null; onTeam: (t: TeamSched | null) => void }) {
  const [view, setView] = useState<'log' | 'sched'>('log');
  const [code, setCode] = useState(savedCode);
  const [input, setInput] = useState('');
  const [remember, setRemember] = useState(true);
  const [rows, setRows] = useState<CoachRow[] | null>(null);
  const [at, setAt] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [err, setErr] = useState('');
  const today = todayIso();

  const load = async (c: string, keep = remember) => {
    setState('loading'); setErr('');
    try {
      const r = await fetchTeam(c);
      setRows(r.rows); setAt(r.now); setCode(c); setState('idle');
      try { if (keep) localStorage.setItem(KEY, c); } catch { /* storage off */ }
    } catch (e) {
      setState('error'); setErr((e as Error).message);
      if (/coach code/i.test((e as Error).message)) { setCode(''); setRows(null); try { localStorage.removeItem(KEY); } catch { /* */ } }
    }
  };
  useEffect(() => { if (code) void load(code, true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const reviews = useMemo(() => sortReviews((rows ?? []).map(r => review(r, today)).filter((x): x is Review => !!x)), [rows, today]);
  const lock = () => { try { localStorage.removeItem(KEY); } catch { /* */ } setCode(''); setRows(null); setInput(''); };
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(reviews)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `team-log-${today}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <main className="app no-bar coach">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to the app" onClick={onExit}><Left /></button>
        <h1>Coach view</h1>
      </div>

      {!shareAvailable() ? (
        <>
          <p className="notice warn">The coach view needs the team server. Set it up (see the README), then open this page again.</p>
          <CoachPrivacy open />
        </>
      ) : !rows ? (
        <form className="sec" onSubmit={e => { e.preventDefault(); if (input.trim()) void load(input.trim()); }}>
          <CoachPrivacy open />
          <div className="field">
            <label htmlFor="coach-code">Coach code <span className="hint">(set on the team server; not the team code)</span></label>
            <input id="coach-code" type="password" autoComplete="current-password" value={input} maxLength={80} onChange={e => setInput(e.target.value)} />
          </div>
          <label className="check-row"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember on this device</label>
          <button type="submit" className="btn primary" disabled={!input.trim() || state === 'loading'}>{state === 'loading' ? <><span className="spin" /> Opening…</> : 'Open the team log'}</button>
          {state === 'error' && <p className="err" role="alert">{err}</p>}
        </form>
      ) : (
        <>
          <div className="seg coach-seg" role="group" aria-label="Coach view">
            <button type="button" aria-pressed={view === 'log'} onClick={() => setView('log')}>Wrestlers</button>
            <button type="button" aria-pressed={view === 'sched'} onClick={() => setView('sched')}>Team schedule</button>
          </div>
          {view === 'sched' ? <CoachSchedule code={code} team={team} onTeam={onTeam} today={today} /> : <>
          <div className="coach-bar">
            <p className="fine tnum">{reviews.length} wrestler{reviews.length === 1 ? '' : 's'} sharing{at ? ` · as of ${time(at)}` : ''}</p>
            <div className="coach-actions">
              <button type="button" className="btn ghost sm" disabled={state === 'loading'} onClick={() => void load(code)}>{state === 'loading' ? 'Loading…' : 'Refresh'}</button>
              <button type="button" className="btn ghost sm" disabled={!reviews.length} onClick={download}>Download CSV</button>
              <button type="button" className="btn ghost sm" onClick={lock}>Lock</button>
            </div>
          </div>
          {state === 'error' && <p className="err" role="alert">{err}</p>}
          <p className="fine">Flags are hints from what wrestlers tapped in the app, not measurements: a meal counts only when they mark it, so low calories can mean meals not logged. Weigh-ins are what they typed.</p>
          {!reviews.length && <p className="notice">No one is sharing yet. Wrestlers turn it on in Me → Team and privacy → Share with my coach.</p>}
          {reviews.map(r => <WrestlerCard key={r.id} r={r} today={today} code={code} onRemoved={() => setRows(rs => (rs ?? []).filter(x => x.id !== r.id))} />)}
          <CoachPrivacy />
          </>}
        </>
      )}
    </main>
  );
}

/** What a coach sees, what they never see, and how a wrestler turns sharing on and off. */
function CoachPrivacy({ open }: { open?: boolean }) {
  return (
    <details className="card coach-privacy" open={open}>
      <summary><b>What you see, and what you don’t</b></summary>
      <div className="cp-cols">
        <div>
          <h3 className="h">You see</h3>
          <ul>
            <li>Only wrestlers who turned on “Share with my coach”, under the name they typed</li>
            <li>Their weigh-ins and goal weight, goal date and goals</li>
            <li>Their daily targets, and the meals, foods and water they logged in the last 2 weeks</li>
            <li>Flags worth a look, worked out from those logs</li>
          </ul>
        </div>
        <div>
          <h3 className="h">You never see</h3>
          <ul>
            <li>Anyone who didn’t turn sharing on</li>
            <li>Their pantry, favorite foods, foods to avoid or reminders</li>
            <li>Wrestlers never see each other’s logs, or yours</li>
          </ul>
        </div>
      </div>
      <p className="fine">A wrestler turns sharing on or off in Me → Team and privacy. Turning it off deletes their log from the team server.</p>
    </details>
  );
}

function WrestlerCard({ r, today, code, onRemoved }: { r: Review; today: string; code: string; onRemoved: () => void }) {
  const [armed, setArmed] = useState(false);
  const [err, setErr] = useState('');
  const d = r.data, t = d.targets;
  const warn = r.flags.some(f => f.level === 'warn');
  const goalWhen = d.goalEvent ? `${d.goalEvent}, ${niceDate(d.goalDate)}` : d.goalDate ? niceDate(d.goalDate) : '';
  const last = r.lastDay;
  const remove = async () => {
    if (!armed) { setArmed(true); return; }
    try { await removeWrestler(code, r.id); onRemoved(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <details className={`sec wcard${warn ? ' flagged' : ''}`}>
      <summary>
        <span className="wc-name">{r.name}</span>
        <span className="wc-line tnum">
          {r.weight ? `${r.weight} lb` : '—'}{d.goalWeight ? ` → ${d.goalWeight}` : ''}
          {d.goalWeight && r.weight ? ` (${r.toGo > 0 ? `${r.toGo} to go` : r.toGo < 0 ? `${-r.toGo} under` : 'at goal'})` : ''}
          {r.change ? ` · ${signed(r.change.lb)} lb in ${r.change.span} days` : ''}
        </span>
        {r.flags.length > 0 && (
          <ul className="flags">{r.flags.map(f => <li key={f.text} className={`flag ${f.level}`}>{f.text}</li>)}</ul>
        )}
      </summary>
      <div className="wc-body">
        <p className="fine tnum">
          Goal: {d.goalWeight || '—'} lb{goalWhen ? ` by ${goalWhen}` : ''}
          {r.weighedOn ? ` · last weigh-in ${niceDate(r.weighedOn)}` : ' · no weigh-ins logged'}
          {r.updated ? ` · sent ${time(r.updated)}` : ''}
        </p>
        <p className="fine tnum">
          Plan: {fmt(t.kcal)} cal, {t.P} g protein, {t.waterOz}+ oz water{t.bigCut ? ' · coming down big' : ''}
          {d.leniency ? ` · leniency: ${LENIENCY.find(l => l.level === d.leniency)?.label.split(':')[0] ?? 'on'}` : ''}
          {d.goals.length ? ` · goals: ${d.goals.join(', ')}` : ''}
        </p>
        <Spark weights={d.weights} />
        {last && (
          <p className="fine tnum">
            {niceDate(last.date)}{last.date === today ? ' (so far)' : ''}: {fmt(last.ate.kcal)} of {fmt(last.plan.kcal)} cal, {last.ate.P} of {last.plan.P} g protein, {last.water} of {last.waterTarget} oz water, {last.meals.length} of {last.of} meals logged
          </p>
        )}
        {d.days.length > 0 && (
          <div className="tscroll">
            <table className="wtable tnum">
              <thead><tr><th scope="col">Day</th><th scope="col">Weight</th><th scope="col">Calories</th><th scope="col">Protein</th><th scope="col">Water</th><th scope="col">Meals</th></tr></thead>
              <tbody>
                {[...d.days].reverse().map(x => (
                  <tr key={x.date} className={x.plan.kcal && x.ate.kcal < x.plan.kcal * 0.75 && x.date < today ? 'low' : ''}>
                    <th scope="row">{niceDate(x.date)}<small>{KIND_SHORT[x.kind] ?? x.kind}{x.flex === 'flex' ? ' · flex' : ''}</small></th>
                    <td>{d.weights[x.date] ?? ''}</td>
                    <td>{fmt(x.ate.kcal)}<small>of {fmt(x.plan.kcal)}</small></td>
                    <td>{x.ate.P}<small>of {x.plan.P}</small></td>
                    <td>{x.water}<small>of {x.waterTarget}</small></td>
                    <td className="meals">{x.meals.length ? x.meals.join('; ') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {r.lastLogged && daysBetween(r.lastLogged, today) > 14 && <p className="fine">Last log is more than two weeks old.</p>}
        <button type="button" className="linkbtn danger-link" onClick={remove}>{armed ? `Tap again to remove ${r.name} from the list` : 'Remove from the list'}</button>
        {armed && <span className="hint">Their app keeps sharing unless they turn it off, so they’ll come back after their next log.</span>}
        {err && <p className="err" role="alert">{err}</p>}
      </div>
    </details>
  );
}
