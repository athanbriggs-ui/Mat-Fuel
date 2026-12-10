// The coach changes the team schedule for everyone: events, the usual practice week and days off. Saved on the team
// server; every wrestler's app picks it up the next time it opens. Wrestlers' own changes still go on top of it.
import { useState } from 'react';
import type { TeamEvent } from '../data/schedule';
import { addDays, isoDate, parseDate } from '../lib/profile';
import { dateRange, eventTitle, niceDate, type WeekKind } from '../lib/schedule';
import { DOW, toHM } from '../lib/mysched';
import { currentTeamSched, saveTeamSched, type TeamSched } from '../lib/teamsched';

const shift = (iso: string, n: number) => isoDate(addDays(parseDate(iso)!, n));
const spanDays = (e: TeamEvent) => (e.end ? Math.round((parseDate(e.end)!.getTime() - parseDate(e.start)!.getTime()) / 864e5) + 1 : 1);
const MON_FIRST = [1, 2, 3, 4, 5, 6, 0];
const KIND_LABEL: Record<WeekKind, string> = { practice: 'Practice', lift: 'Practice + lift', break: 'Rest' };
const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const newKey = () => `c${Math.random().toString(36).slice(2, 10)}`;
type Draft = ReturnType<typeof currentTeamSched>;

function EventEditor({ e, onChange, onRemove, onDone }: { e: TeamEvent; onChange: (e: TeamEvent) => void; onRemove: () => void; onDone: () => void }) {
  const [armed, setArmed] = useState(false);
  const days = spanDays(e);
  const id = e.key ?? e.start;
  const setDays = (n: number) => {
    const { end: _drop, ...rest } = e;
    const w = (e.weighTimes ?? []).slice(0, n);
    onChange({ ...rest, ...(n > 1 ? { end: shift(e.start, n - 1) } : {}), ...(w.some(Boolean) ? { weighTimes: w } : {}) });
  };
  const setStart = (start: string) => { if (!parseDate(start)) return; const { end: _drop, ...rest } = e; onChange({ ...rest, start, ...(days > 1 ? { end: shift(start, days - 1) } : {}) }); };
  const setWeigh = (i: number, t: string) => {
    const w = Array.from({ length: days }, (_, j) => (j === i ? t : e.weighTimes?.[j] ?? ''));
    const { weighTimes: _drop, ...rest } = e;
    onChange(w.some(Boolean) ? { ...rest, weighTimes: w } : rest);
  };
  return (
    <div className="cs-edit">
      <div className="field">
        <label htmlFor={`cs-n-${id}`}>Name</label>
        <input id={`cs-n-${id}`} type="text" maxLength={60} value={e.name} onChange={x => onChange({ ...e, name: x.target.value })} />
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor={`cs-s-${id}`}>First day</label>
          <input id={`cs-s-${id}`} type="date" value={e.start} onChange={x => setStart(x.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`cs-d-${id}`}>How many days</label>
          <select id={`cs-d-${id}`} value={days} onChange={x => setDays(Number(x.target.value))}>
            {[1, 2, 3].map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
          </select>
        </div>
      </div>
      {Array.from({ length: days }, (_, i) => (
        <div className="field" key={i}>
          <label htmlFor={`cs-w${i}-${id}`}>{days > 1 ? `Weigh-in, day ${i + 1}` : 'Weigh-in'} <span className="hint">(empty: after school on a weekday, morning on a weekend)</span></label>
          <input id={`cs-w${i}-${id}`} type="time" value={e.weighTimes?.[i] ?? ''} onChange={x => setWeigh(i, x.target.value)} />
        </div>
      ))}
      <details className="opt-more" open={!!(e.where || e.time)}>
        <summary>More options <span className="hint">(where, first match, home)</span></summary>
        <div className="grid2">
          <div className="field">
            <label htmlFor={`cs-p-${id}`}>Where</label>
            <input id={`cs-p-${id}`} type="text" maxLength={80} value={e.where ?? ''} onChange={x => onChange({ ...e, where: x.target.value || undefined })} />
          </div>
          <div className="field">
            <label htmlFor={`cs-t-${id}`}>First match</label>
            <input id={`cs-t-${id}`} type="time" value={toHM(e.time)} onChange={x => onChange({ ...e, time: x.target.value || undefined })} />
          </div>
        </div>
        <label className="check-row"><input type="checkbox" checked={!!e.home} onChange={x => onChange({ ...e, home: x.target.checked || undefined })} /> Home meet</label>
      </details>
      <div className="row2">
        <button type="button" className="btn ghost cs-del" onClick={() => (armed ? onRemove() : setArmed(true))}>{armed ? 'Tap again to remove' : 'Remove event'}</button>
        <button type="button" className="btn primary" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}

export function CoachSchedule({ code, team, onTeam, today }: { code: string; team: TeamSched | null; onTeam: (t: TeamSched | null) => void; today: string }) {
  const [d, setD] = useState<Draft>(currentTeamSched);
  const [open, setOpen] = useState<string | null>(null);
  const [off, setOff] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [resetArmed, setResetArmed] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(currentTeamSched());
  const bad = d.events.find(e => !e.name.trim());

  const setEvent = (key: string, e: TeamEvent) => setD({ ...d, events: d.events.map(x => (x.key === key ? e : x)) });
  const add = () => {
    const e: TeamEvent = { key: newKey(), start: shift(today, 7), name: 'New event' };
    setD({ ...d, events: [...d.events, e] }); setOpen(e.key!);
  };
  const run = async (s: Draft | null) => {
    setBusy(true); setErr(''); setMsg('');
    try {
      const t = await saveTeamSched(code, s ? { ...s, events: [...s.events].sort((a, b) => a.start.localeCompare(b.start)) } : null);
      onTeam(t);
      // the app now follows the saved schedule; start the next edit from it
      setTimeout(() => setD(currentTeamSched()), 0);
      setOpen(null); setResetArmed(false);
      setMsg(t ? 'Saved. Every wrestler’s app picks it up the next time it opens.' : 'Back to the printed schedule for everyone.');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const sorted = [...d.events].sort((a, b) => a.start.localeCompare(b.start));
  const past = sorted.filter(e => (e.end ?? e.start) < today), coming = sorted.filter(e => (e.end ?? e.start) >= today);
  const row = (e: TeamEvent) => (
    <li key={e.key}>
      {open === e.key ? (
        <EventEditor e={e} onChange={x => setEvent(e.key!, x)} onRemove={() => { setD({ ...d, events: d.events.filter(x => x.key !== e.key) }); setOpen(null); }} onDone={() => setOpen(null)} />
      ) : (
        <button type="button" className="cs-row" onClick={() => setOpen(e.key!)}>
          <span className="sd tnum">{dateRange(e)}</span>
          <span className="sn">{eventTitle(e) || 'Untitled'}{e.weighTimes?.some(Boolean) && <small> · weigh-in {e.weighTimes.filter(Boolean).join(', ')}</small>}</span>
          <span className="linkbtn">Edit</span>
        </button>
      )}
    </li>
  );

  return (
    <section className="sec coach-sched" aria-labelledby="cs-h">
      <h2 className="h" id="cs-h">Team schedule</h2>
      <p className="fine">Changes you save here update every wrestler’s schedule the next time they open the app. Wrestlers can still change their own copy (not going, their own weigh-in time); that only changes their plan.</p>
      <p className="fine tnum"><b>{team ? `Your saved schedule · ${when(team.at)}` : 'Using the schedule built into the app'}</b></p>

      <h3 className="h">Events</h3>
      <ol className="cs-list">{coming.map(row)}</ol>
      <button type="button" className="btn ghost" onClick={add}>+ Add an event</button>
      {past.length > 0 && (
        <details className="ev-more" open={showPast} onToggle={x => setShowPast((x.target as HTMLDetailsElement).open)}>
          <summary>Past events ({past.length})</summary>
          <ol className="cs-list">{past.map(row)}</ol>
        </details>
      )}

      <h3 className="h">Usual practice week</h3>
      <ul className="cs-week">
        {MON_FIRST.map(i => (
          <li key={i}>
            <label htmlFor={`cs-wk-${i}`}>{DOW[i]}</label>
            <select id={`cs-wk-${i}`} value={d.week[i]} onChange={x => setD({ ...d, week: d.week.map((k, j) => (j === i ? x.target.value as WeekKind : k)) })}>
              {(Object.keys(KIND_LABEL) as WeekKind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </li>
        ))}
      </ul>

      <h3 className="h">Days off</h3>
      {d.daysOff.length === 0 ? <p className="fine">None.</p> : (
        <ul className="cs-off">
          {d.daysOff.map(x => <li key={x}><span>{niceDate(x)}</span><button type="button" className="xbtn" aria-label={`Remove ${niceDate(x)}`} onClick={() => setD({ ...d, daysOff: d.daysOff.filter(y => y !== x) })}>×</button></li>)}
        </ul>
      )}
      <div className="row-add">
        <input type="date" aria-label="Add a day off" value={off} onChange={x => setOff(x.target.value)} />
        <button type="button" className="btn ghost" disabled={!parseDate(off)} onClick={() => { setD({ ...d, daysOff: [...new Set([...d.daysOff, off])].sort() }); setOff(''); }}>Add</button>
      </div>

      {bad && <p className="err" role="alert">Every event needs a name.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="notice" role="status">{msg}</p>}
      <button type="button" className="btn primary wide" disabled={!dirty || !!bad || busy} onClick={() => void run(d)}>{busy ? 'Saving…' : 'Save for the whole team'}</button>
      {dirty && <button type="button" className="linkbtn" onClick={() => { setD(currentTeamSched()); setOpen(null); }}>Undo my changes</button>}
      {team && (
        <button type="button" className="linkbtn" disabled={busy} onClick={() => (resetArmed ? void run(null) : setResetArmed(true))}>
          {resetArmed ? 'Tap again: everyone goes back to the built-in schedule' : 'Go back to the built-in schedule'}
        </button>
      )}
    </section>
  );
}
