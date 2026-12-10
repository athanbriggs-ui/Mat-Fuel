// Schedule: the next weigh-in, the next 7 days, the wrestler's usual week (practice days and times, extras, days off),
// and every event, each one changeable. Changes only change this wrestler's plan, never the team's schedule.
import { useEffect, useRef, useState } from 'react';
import { DAYS_OFF, EVENTS, SEASON, type TeamEvent } from '../data/schedule';
import { addDays, isoDate, parseDate } from '../lib/profile';
import { dateRange, dayInfo, daysBetween, eventTitle, KIND_LONG, KIND_SHORT, niceDate, weighInFor, weighInWords, weekKind } from '../lib/schedule';
import {
  clockRange, datesOf, DOW, eventRows, eventTime, EXTRA_TYPES, extraKcal, extrasOn, extraWater, LEVELS, newId, practiceOn, teamId, toHM, usualWeek, weekdayName,
  type EventEdit, type Extra, type ExtraLevel, type MyEvent, type PracticeDay, type UserSched, type WeekKind,
} from '../lib/mysched';
import { fmt } from '../lib/calc';
import { go } from '../lib/route';
import { relDay } from './Today';
import { Left, Right } from './Icons';

const shift = (iso: string, n: number) => isoDate(addDays(parseDate(iso)!, n));
const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const KINDS: { id: WeekKind; label: string }[] = [{ id: 'practice', label: 'Practice' }, { id: 'lift', label: 'Practice + lift' }, { id: 'break', label: 'Rest' }];
const MON_FIRST = [1, 2, 3, 4, 5, 6, 0];
const SHOW_EVENTS = 4;   // upcoming events shown before "more coming up"
const eventHref = (id: string) => `#schedule/event/${encodeURIComponent(id)}`;
const EVENTS_BY_ID = (id: string) => EVENTS.find(e => teamId(e) === id);

function TimePair({ id, value, onChange }: { id: string; value: { start?: string; end?: string }; onChange: (v: { start?: string; end?: string }) => void }) {
  return (
    <div className="grid2 times">
      <div className="field">
        <label htmlFor={`${id}-s`}>Starts</label>
        <input id={`${id}-s`} type="time" value={value.start ?? ''} onChange={e => onChange({ ...value, start: e.target.value || undefined })} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-e`}>Ends</label>
        <input id={`${id}-e`} type="time" value={value.end ?? ''} onChange={e => onChange({ ...value, end: e.target.value || undefined })} />
      </div>
    </div>
  );
}

const usualLine = (d: PracticeDay) => (d.kind === 'break' ? 'Rest' : `${d.kind === 'lift' ? 'Practice + lift' : 'Practice'}${d.start ? ` · ${clockRange(d.start, d.end)}` : ''}`);

export function ScheduleMain({ sched, today, weight, onSched, onOpenDay, teamAt }: {
  sched: UserSched; today: string; weight: number; onSched: (s: UserSched) => void; onOpenDay: (d: string) => void;
  teamAt?: string;   // when the coach last saved the team schedule
}) {
  const [day, setDay] = useState<string | null>(null);
  const info = dayInfo(today);
  const nextE = info.event ? { event: info.event, date: today, days: 0 } : info.next;
  const rows = eventRows(sched);
  const week = usualWeek(sched);
  const anyTimes = week.some(d => d.start);
  const isDone = (r: typeof rows[number]) => (r.event.end ?? r.event.start) < today;
  const upcoming = rows.filter(r => !isDone(r)), past = rows.filter(isDone).reverse();
  const evRow = (r: typeof rows[number]) => {
    const e = r.event, done = isDone(r);
    return (
      <li key={r.id} className={`${done ? 'done' : ''}${r.going ? '' : ' skipped'}`}>
        <a href={eventHref(r.id)}>
          <span className="sd tnum">{dateRange(e)}</span>
          <span className="sn">{eventTitle(e)}
            {!r.going && <span className="pill x2">not going</span>}
            {r.mine && <span className="pill mine">mine</span>}
            {r.edited && <span className="pill x2">changed</span>}
          </span>
          <span className="sw">{done ? 'Done' : e.start <= today ? 'Now' : `${daysBetween(today, e.start)} days`}</span>
        </a>
      </li>
    );
  };
  return (
    <main className="app tabbed">
      <div className="tab-head"><h1>Schedule</h1><span className="sub">{SEASON} season</span></div>

      {nextE ? (
        <a className="card nextw" href={eventHref(nextE.event.id ?? teamId(nextE.event))}>
          <span className="h">{info.event ? 'Today' : 'Next weigh-in'}</span>
          <b className="nw-name">{eventTitle(nextE.event)}</b>
          <span className="nw-when tnum">{dateRange(nextE.event)} · {inDays(nextE.days)}</span>
          <span className="fine">{weighInWords(weighInFor(nextE.event, 0))}{nextE.event.weighTimes?.[0] ? '' : ' (check the time with your coach)'}{nextE.event.where ? ` · ${nextE.event.where}` : ''}</span>
          <Right className="nw-go" />
        </a>
      ) : <p className="notice">No more weigh-ins this season. Your plan follows your usual week.</p>}

      <section className="sec" aria-labelledby="n7-h">
        <h2 className="h" id="n7-h">Next 7 days</h2>
        <ul className="n7">
          {Array.from({ length: 7 }, (_, i) => shift(today, i)).map(d => {
            const di = dayInfo(d);
            const pr = practiceOn(d, sched);
            const ex = di.event ? [] : extrasOn(d, sched);
            const what = di.event ? eventTitle(di.event) : pr.kind === 'break' ? 'No practice' : `${pr.kind === 'lift' ? 'Practice + lift' : 'Practice'}${pr.start ? ` ${clockRange(pr.start, pr.end)}` : ''}`;
            return (
              <li key={d}>
                <button type="button" onClick={() => setDay(d)} aria-label={`${relDay(d, today)}, ${niceDate(d)}: ${KIND_LONG[di.kind]}. ${what}. Change this day`}>
                  <span className="n7-d"><b>{d === today ? 'Today' : niceDate(d, { weekday: 'short' })}</b><small className="tnum">{niceDate(d, { month: 'short', day: 'numeric' })}</small></span>
                  <span className="n7-m">
                    <span className={`dn-kind k-${di.kind}`}>{KIND_SHORT[di.kind]}</span>
                    <span className="n7-w">{what}{ex.length ? ` · + ${ex.map(x => x.type.toLowerCase()).join(', ')}` : ''}</span>
                  </span>
                  {sched.days[d] && <span className="pill x2">changed</span>}
                  <Right width={16} height={16} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="sec" aria-labelledby="uw-h">
        <div className="sec-head">
          <h2 className="h" id="uw-h">My usual week</h2>
          <a className="linkbtn" href="#schedule/week">Change</a>
        </div>
        <a className="card uw" href="#schedule/week">
          <ul className="uw-list">
            {MON_FIRST.map(i => <li key={i}><b>{DOW[i]}</b><span>{usualLine(week[i])}</span></li>)}
          </ul>
          {!anyTimes && <span className="fine">Add your practice times and the plan tells you when to eat your snacks.</span>}
          {sched.extras.length > 0 && <span className="fine">Extras: {sched.extras.map(x => `${x.type} (${x.days.map(n => DOW[n]).join(', ')})`).join(' · ')}</span>}
        </a>
      </section>

      <section className="sec" aria-labelledby="ev-h">
        <div className="sec-head">
          <h2 className="h" id="ev-h">Events</h2>
          <a className="linkbtn" href={eventHref('new')}>+ Add an event</a>
        </div>
        {upcoming.length === 0 && <p className="fine">No events coming up. Add your own if you have one.</p>}
        {upcoming.length > 0 && <ol className="sched-list evlist">{upcoming.slice(0, SHOW_EVENTS).map(evRow)}</ol>}
        {upcoming.length > SHOW_EVENTS && (
          <details className="ev-more">
            <summary>{upcoming.length - SHOW_EVENTS} more coming up</summary>
            <ol className="sched-list evlist">{upcoming.slice(SHOW_EVENTS).map(evRow)}</ol>
          </details>
        )}
        {past.length > 0 && (
          <details className="ev-more">
            <summary>Past events ({past.length})</summary>
            <ol className="sched-list evlist">{past.map(evRow)}</ol>
          </details>
        )}
      </section>
      <p className="fine">Changes here only change your own plan. The team’s schedule stays the same for everyone else{teamAt ? `. Your coach last updated the team schedule ${niceDate(teamAt.slice(0, 10))}` : ''}.</p>

      {day && <DaySheet date={day} today={today} sched={sched} weight={weight} onSched={onSched} onClose={() => setDay(null)}
        onOpen={() => { const d = day; setDay(null); onOpenDay(d); }} />}
    </main>
  );
}

function DaySheet({ date, today, sched, weight, onSched, onClose, onOpen }: {
  date: string; today: string; sched: UserSched; weight: number; onSched: (s: UserSched) => void; onClose: () => void; onOpen: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const info = dayInfo(date);
  const pr = practiceOn(date, sched);
  const one = sched.days[date];
  const wd = parseDate(date)!.getDay();
  const usual = usualWeek(sched)[wd];
  const [d, setD] = useState<PracticeDay>({ kind: weekKind(date), ...(pr.start ? { start: pr.start } : {}), ...(pr.end ? { end: pr.end } : {}), ...(one?.noExtras ? { noExtras: true } : {}) });
  const ex = sched.extras.filter(x => x.days.includes(wd));
  const save = () => {
    const keep: PracticeDay = { kind: d.kind, ...(d.kind !== 'break' && d.start ? { start: d.start } : {}), ...(d.kind !== 'break' && d.end ? { end: d.end } : {}), ...(d.noExtras ? { noExtras: true } : {}) };
    onSched({ ...sched, days: { ...sched.days, [date]: keep } });
    ref.current?.close();
  };
  const reset = () => { const days = { ...sched.days }; delete days[date]; onSched({ ...sched, days }); ref.current?.close(); };
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="ds-h" onClose={onClose}>
      <div className="sheet-head">
        <div>
          <h2 id="ds-h">{relDay(date, today)}, {niceDate(date, { month: 'short', day: 'numeric' })}</h2>
          <p className="sub">Plan: {KIND_LONG[info.kind].toLowerCase()}</p>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>Close</button>
      </div>
      {info.event ? (
        <>
          <p className="notice">{eventTitle(info.event)}{info.eventDays! > 1 ? `, day ${info.eventDay} of ${info.eventDays}` : ''}: {weighInWords(info.weighIn!)}. Change it, or say you’re not wrestling in it, on the event.</p>
          <button type="button" className="btn ghost" onClick={() => { ref.current?.close(); go(eventHref(info.event!.id ?? teamId(info.event!))); }}>Open the event</button>
        </>
      ) : (
        <>
          <p className="fine">Just this day. Your usual {weekdayName(wd)}: {usualLine(usual).toLowerCase()}.</p>
          <div className="seg" role="group" aria-label="Training this day">
            {KINDS.map(k => <button key={k.id} type="button" aria-pressed={d.kind === k.id} onClick={() => setD({ ...d, kind: k.id })}>{k.label}</button>)}
          </div>
          {d.kind !== 'break' && <TimePair id="ds-t" value={d} onChange={t => setD({ ...d, ...t })} />}
          {ex.length > 0 && (
            <label className="check-row">
              <input type="checkbox" checked={!d.noExtras} onChange={e => setD({ ...d, noExtras: !e.target.checked })} />
              <span>{ex.map(x => x.type).join(', ')} this day <span className="hint">(adds about {fmt(ex.reduce((a, x) => a + extraKcal(x, weight), 0))} calories)</span></span>
            </label>
          )}
          <div className="row2">
            {one ? <button type="button" className="btn ghost" onClick={reset}>Back to usual</button> : <span />}
            <button type="button" className="btn primary" onClick={save}>Save this day</button>
          </div>
        </>
      )}
      <button type="button" className="linkbtn" onClick={onOpen}>See this day’s meals</button>
    </dialog>
  );
}

export function WeekPage({ sched, weight, onSched, say }: { sched: UserSched; weight: number; onSched: (s: UserSched) => void; say: (m: string) => void }) {
  const week = usualWeek(sched);
  const trainDays = week.filter(d => d.kind !== 'break');
  const allSame = trainDays.length > 0 && trainDays.every(d => d.start === trainDays[0].start && d.end === trainDays[0].end);
  const [same, setSame] = useState(allSame);
  const setWeek = (next: PracticeDay[]) => onSched({ ...sched, week: next });
  const setDay = (i: number, d: PracticeDay) => {
    const kept: PracticeDay = { kind: d.kind, ...(d.kind !== 'break' && d.start ? { start: d.start } : {}), ...(d.kind !== 'break' && d.end ? { end: d.end } : {}) };
    // with "same times", a practice day that's turned on gets the shared times
    const shared = same && kept.kind !== 'break' && week[i].kind === 'break' ? { start: trainDays[0]?.start, end: trainDays[0]?.end } : {};
    setWeek(week.map((x, j) => (j === i ? { ...kept, ...Object.fromEntries(Object.entries(shared).filter(([, v]) => v)) } : x)));
  };
  const setAllTimes = (t: { start?: string; end?: string }) => setWeek(week.map(x => (x.kind === 'break' ? x : { kind: x.kind, ...(t.start ? { start: t.start } : {}), ...(t.end ? { end: t.end } : {}) })));
  const [newOff, setNewOff] = useState('');

  return (
    <main className="app tabbed">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to the schedule" onClick={() => go('#schedule')}><Left /></button>
        <h1>My usual week</h1>
      </div>
      <p className="fine">Which days you practice or lift, and when. With times set, the plan tells you when to eat the snacks before and after practice. Event days and the days before a weigh-in still follow the event.</p>

      <section className="psec" aria-labelledby="wk-h">
        <h2 className="h" id="wk-h">Practice</h2>
        <label className="check-row">
          <input type="checkbox" checked={same} onChange={e => { setSame(e.target.checked); if (e.target.checked && trainDays[0]) setAllTimes(trainDays[0]); }} />
          <span>Same times every practice day</span>
        </label>
        {same && trainDays.length > 0 && <TimePair id="wk-all" value={trainDays[0]} onChange={setAllTimes} />}
        <ul className="wk">
          {MON_FIRST.map(i => (
            <li key={i}>
              <div className="wk-top">
                <b>{weekdayName(i)}</b>
                <select aria-label={`${weekdayName(i)}: training`} value={week[i].kind} onChange={e => setDay(i, { ...week[i], kind: e.target.value as WeekKind })}>
                  {KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
                </select>
              </div>
              {!same && week[i].kind !== 'break' && <TimePair id={`wk-${i}`} value={week[i]} onChange={t => setDay(i, { ...week[i], ...t })} />}
            </li>
          ))}
        </ul>
        {sched.week && (
          <button type="button" className="linkbtn" onClick={() => { onSched({ ...sched, week: null }); setSame(false); say('Back to the team’s usual week, with no times.'); }}>Use the team’s usual week</button>
        )}
      </section>

      <Extras sched={sched} weight={weight} onSched={onSched} />

      <section className="psec" aria-labelledby="off-h">
        <h2 className="h" id="off-h">Days off</h2>
        <ul className="offlist">
          {DAYS_OFF.map(d => (
            <li key={d}>
              <label className="check-row">
                <input type="checkbox" checked={!sched.offDrop.includes(d)} onChange={e => onSched({ ...sched, offDrop: e.target.checked ? sched.offDrop.filter(x => x !== d) : [...sched.offDrop, d] })} />
                <span>{niceDate(d, { weekday: 'short', month: 'short', day: 'numeric' })} <span className="hint">· team day off</span></span>
              </label>
            </li>
          ))}
          {sched.offAdd.slice().sort().map(d => (
            <li key={d} className="offmine">
              <span>{niceDate(d, { weekday: 'short', month: 'short', day: 'numeric' })} <span className="hint">· my day off</span></span>
              <button type="button" className="xbtn" aria-label={`Remove ${niceDate(d)}`} onClick={() => onSched({ ...sched, offAdd: sched.offAdd.filter(x => x !== d) })}>×</button>
            </li>
          ))}
        </ul>
        <form className="wrow" onSubmit={e => { e.preventDefault(); if (newOff && !sched.offAdd.includes(newOff)) { onSched({ ...sched, offAdd: [...sched.offAdd, newOff] }); setNewOff(''); } }}>
          <div className="field">
            <label htmlFor="off-new">Add a day off</label>
            <input id="off-new" type="date" value={newOff} onChange={e => setNewOff(e.target.value)} />
          </div>
          <button type="submit" className="btn ghost" disabled={!newOff}>Add</button>
        </form>
        <p className="fine">Unchecked team days off are practice days for you.</p>
      </section>
    </main>
  );
}

function Extras({ sched, weight, onSched }: { sched: UserSched; weight: number; onSched: (s: UserSched) => void }) {
  const blank = { type: 'Run', days: [] as number[], start: '', min: '30', level: 1 as ExtraLevel };
  const [x, setX] = useState(blank);
  const [open, setOpen] = useState(false);
  const min = Math.round(Number(x.min));
  const ok = x.days.length > 0 && min >= 5 && min <= 300;
  const add = () => {
    if (!ok) return;
    const e: Extra = { id: newId('x'), type: x.type, days: [...x.days].sort(), start: x.start, min, level: x.level };
    onSched({ ...sched, extras: [...sched.extras, e] });
    setX(blank); setOpen(false);
  };
  return (
    <section className="psec" aria-labelledby="ex-h">
      <h2 className="h" id="ex-h">Extras</h2>
      <p className="fine">Training on top of practice: a run, a lift, club practice, another sport. On those days the plan adds the food it burns, so it doesn’t eat into making weight. Extras never take food away.</p>
      {sched.extras.length > 0 && (
        <ul className="exlist">
          {sched.extras.map(e => (
            <li key={e.id} className="card">
              <div>
                <b>{e.type}</b> <span className="sub">· {e.min} min · {LEVELS[e.level].toLowerCase()}</span>
                <span className="fine">{e.days.map(n => DOW[n]).join(', ')}{e.start ? ` at ${clockRange(e.start)}` : ''} · +{fmt(extraKcal(e, weight))} cal, +{extraWater(e)} oz water</span>
              </div>
              <button type="button" className="xbtn" aria-label={`Remove ${e.type}`} onClick={() => onSched({ ...sched, extras: sched.extras.filter(y => y.id !== e.id) })}>×</button>
            </li>
          ))}
        </ul>
      )}
      {!open ? <button type="button" className="btn ghost" onClick={() => setOpen(true)}>+ Add an extra</button> : (
        <div className="card exform">
          <div className="grid2">
            <div className="field">
              <label htmlFor="ex-type">What</label>
              <select id="ex-type" value={x.type} onChange={e => setX({ ...x, type: e.target.value })}>
                {EXTRA_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ex-min">How long</label>
              <div className="unit"><input id="ex-min" type="number" inputMode="numeric" min={5} max={300} value={x.min} onChange={e => setX({ ...x, min: e.target.value })} /><em>min</em></div>
            </div>
          </div>
          <span className="lbl" id="ex-days">Which days</span>
          <div className="chips daypick" role="group" aria-labelledby="ex-days">
            {MON_FIRST.map(i => <button key={i} type="button" className="chip" aria-pressed={x.days.includes(i)} onClick={() => setX({ ...x, days: x.days.includes(i) ? x.days.filter(n => n !== i) : [...x.days, i] })}>{DOW[i]}</button>)}
          </div>
          <span className="lbl" id="ex-lvl">How hard</span>
          <div className="seg" role="group" aria-labelledby="ex-lvl">
            {LEVELS.map((l, i) => <button key={l} type="button" aria-pressed={x.level === i} onClick={() => setX({ ...x, level: i as ExtraLevel })}>{l}</button>)}
          </div>
          <div className="field">
            <label htmlFor="ex-start">Starts <span className="hint">(optional)</span></label>
            <input id="ex-start" type="time" value={x.start} onChange={e => setX({ ...x, start: e.target.value })} />
          </div>
          {ok && <p className="fine tnum">About {fmt(extraKcal({ min, level: x.level }, weight))} calories and {extraWater({ min })} oz of water added on those days.</p>}
          <div className="row2">
            <button type="button" className="btn ghost" onClick={() => { setX(blank); setOpen(false); }}>Cancel</button>
            <button type="button" className="btn primary" disabled={!ok} onClick={add}>Add extra</button>
          </div>
        </div>
      )}
    </section>
  );
}

interface Draft { name: string; start: string; days: number; where: string; time: string; weigh: string[] }
const draftOf = (e: Pick<TeamEvent, 'name' | 'start' | 'end' | 'where' | 'time' | 'weighTimes'>): Draft => ({
  name: e.name, start: e.start, days: datesOf(e.start, e.end).length, where: e.where ?? '', time: toHM(e.time), weigh: [0, 1, 2].map(i => e.weighTimes?.[i] ?? ''),
});

export function EventPage({ id, sched, today, onSched, say }: { id: string; sched: UserSched; today: string; onSched: (s: UserSched) => void; say: (m: string) => void }) {
  const rows = eventRows(sched);
  const row = rows.find(r => r.id === id);
  const isNew = id === 'new';
  const team = row && !row.mine ? row : null;
  const original = team ? (row!.event) : null;
  const [d, setD] = useState<Draft>(() => (row ? draftOf(row.event) : { name: '', start: shift(today, 7), days: 1, where: '', time: '', weigh: ['', '', ''] }));
  const [delArmed, setDelArmed] = useState(false);
  useEffect(() => { if (row) setD(draftOf(row.event)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  if (!row && !isNew) {
    return (
      <main className="app tabbed">
        <div className="pnav top"><button type="button" className="iconbtn" aria-label="Back to the schedule" onClick={() => go('#schedule')}><Left /></button><h1>Event</h1></div>
        <p className="notice">That event isn’t on your schedule anymore.</p>
      </main>
    );
  }
  const end = d.days > 1 ? shift(d.start, d.days - 1) : undefined;
  const ok = d.name.trim().length > 0 && !!parseDate(d.start);
  const weighFor = (i: number) => d.weigh[i] ?? '';
  const defaultWeigh = (i: number) => {
    if (!parseDate(d.start)) return '';
    const wd = parseDate(d.start)!.getDay();
    return i > 0 || wd === 0 || wd === 6 ? 'morning' : 'after school';
  };
  const weighTimes = Array.from({ length: d.days }, (_, i) => weighFor(i));
  const save = () => {
    if (!ok) return;
    if (isNew || row?.mine) {
      const ev: MyEvent = { id: row?.id ?? newId('m'), name: d.name.trim().slice(0, 60), start: d.start, ...(end ? { end } : {}),
        ...(d.where.trim() ? { where: d.where.trim().slice(0, 80) } : {}), ...(d.time ? { time: d.time } : {}), ...(weighTimes.some(Boolean) ? { weighTimes } : {}) };
      onSched({ ...sched, mine: isNew ? [...sched.mine, ev] : sched.mine.map(m => (m.id === ev.id ? ev : m)) });
      say(isNew ? 'Event added. Your plan leads up to it.' : 'Event saved.');
      go('#schedule');
      return;
    }
    // a team event: keep only what's different from the team's schedule
    const base = EVENTS_BY_ID(id)!;
    const ed: EventEdit = {};
    if (d.name.trim() && d.name.trim() !== base.name) ed.name = d.name.trim().slice(0, 60);
    if (d.start !== base.start) ed.start = d.start;
    if ((end ?? '') !== (base.end ?? '')) ed.end = end ?? '';
    if (d.where.trim() !== (base.where ?? '')) ed.where = d.where.trim().slice(0, 80);
    if (d.time !== toHM(base.time)) ed.time = d.time;
    if (weighTimes.some(Boolean)) ed.weighTimes = weighTimes;
    const edits = { ...sched.edits };
    if (Object.keys(ed).length) edits[id] = ed; else delete edits[id];
    onSched({ ...sched, edits });
    say('Saved for your plan. The team’s schedule is unchanged.');
    go('#schedule');
  };
  const going = row ? row.going : true;
  return (
    <main className="app tabbed">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to the schedule" onClick={() => go('#schedule')}><Left /></button>
        <h1>{isNew ? 'Add an event' : row!.mine ? 'My event' : 'Team event'}</h1>
      </div>
      {team && (
        <section className="psec" aria-label="Wrestling in it">
          <label className="check-row big-check">
            <input type="checkbox" checked={going} onChange={e => onSched({ ...sched, skip: e.target.checked ? sched.skip.filter(x => x !== id) : [...sched.skip, id] })} />
            <span><b>I’m wrestling in this</b><span className="hint"> Off: your plan skips it (no lead-up days, no match-day meals) and follows your usual week instead.</span></span>
          </label>
        </section>
      )}
      {going && (
        <section className="psec" aria-label="Details">
          <div className="field">
            <label htmlFor="ev-name">Name</label>
            <input id="ev-name" type="text" maxLength={60} value={d.name} onChange={e => setD({ ...d, name: e.target.value })} placeholder="e.g. Open tournament" />
          </div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="ev-start">First day</label>
              <input id="ev-start" type="date" value={d.start} onChange={e => setD({ ...d, start: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ev-days">How many days</label>
              <select id="ev-days" value={d.days} onChange={e => setD({ ...d, days: Number(e.target.value) })}>
                {[1, 2, 3].map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
              </select>
            </div>
          </div>
          {d.days > 1 && <span className="lbl">Weigh-in times</span>}
          {Array.from({ length: d.days }, (_, i) => (
            <div className="field" key={i}>
              <label htmlFor={`ev-w${i}`}>{d.days > 1 ? `Day ${i + 1}` : 'Weigh-in'} <span className="hint">(empty: {defaultWeigh(i)})</span></label>
              <input id={`ev-w${i}`} type="time" value={weighFor(i)} onChange={e => setD({ ...d, weigh: d.weigh.map((w, j) => (j === i ? e.target.value : w)) })} />
            </div>
          ))}
          <p className="fine">Before noon counts as a morning weigh-in (match-day meals start right after it); afternoon means a normal breakfast and lunch first. The three days before the first weigh-in get the lead-up plan.</p>
          <details className="opt-more ev-opts" open={!!(d.where || d.time)}>
            <summary>More options <span className="hint">(where, first match)</span></summary>
            <div className="grid2">
              <div className="field">
                <label htmlFor="ev-where">Where <span className="hint">(optional)</span></label>
                <input id="ev-where" type="text" maxLength={80} value={d.where} onChange={e => setD({ ...d, where: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="ev-time">First match <span className="hint">(optional)</span></label>
                <input id="ev-time" type="time" value={d.time} onChange={e => setD({ ...d, time: e.target.value })} />
              </div>
            </div>
            {original && original.time && !d.time && <p className="fine">Team schedule says matches at {eventTime(original.time)}.</p>}
          </details>
          <button type="button" className="btn primary wide" disabled={!ok} onClick={save}>{isNew ? 'Add event' : 'Save'}</button>
        </section>
      )}
      {team && row!.edited && (
        <button type="button" className="linkbtn" onClick={() => { const edits = { ...sched.edits }; delete edits[id]; onSched({ ...sched, edits }); setD(draftOf(EVENTS_BY_ID(id)!)); say('Back to the team’s details.'); }}>Use the team’s details again</button>
      )}
      {row?.mine && (
        <button type="button" className="btn danger" onClick={() => { if (delArmed) { onSched({ ...sched, mine: sched.mine.filter(m => m.id !== id) }); say('Event removed.'); go('#schedule'); } else setDelArmed(true); }}>
          {delArmed ? 'Tap again to remove it' : 'Remove this event'}
        </button>
      )}
    </main>
  );
}
