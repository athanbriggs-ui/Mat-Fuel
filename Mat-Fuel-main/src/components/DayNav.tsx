// The date the plan is for. Opens on today; the team schedule decides what kind of day it is.
import { useEffect, useRef } from 'react';
import { EVENTS, SEASON } from '../data/schedule';
import {
  dateRange, dayInfo, daysBetween, eventTitle, KIND_LONG, KIND_SHORT, niceDate, road, weighInFor, weighInWords, type DayInfo,
} from '../lib/schedule';
import { addDays, isoDate, parseDate } from '../lib/profile';
import { Left, Right } from './Icons';

const shift = (iso: string, n: number) => isoDate(addDays(parseDate(iso)!, n));
const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

function EventLine({ info }: { info: DayInfo }) {
  const e = info.event;
  if (e) {
    const bits = [
      info.eventDays! > 1 ? `Day ${info.eventDay} of ${info.eventDays}` : '',
      e.where ?? (e.home ? 'Home' : ''),
      e.time ? `Matches ${e.time}` : 'Time TBD',
      `${weighInWords(info.weighIn!)} (check with your coach)`,
    ].filter(Boolean);
    return <p className="dn-event"><b>{eventTitle(e)}</b> · {bits.join(' · ')}</p>;
  }
  const n = info.next;
  if (!n) return null;
  return (
    <p className="dn-next tnum">
      Next weigh-in: <b>{eventTitle(n.event)}</b>, {niceDate(n.date)} · {inDays(n.days)} · {weighInWords(weighInFor(n.event, 0))}
      {n.event.note ? ` · ${n.event.note.toLowerCase()}` : ''}
    </p>
  );
}

export function DayNav({ date, today, max, onDate, isFlex = () => false }: {
  date: string; today: string; max: string; onDate: (d: string) => void; isFlex?: (d: string) => boolean;
}) {
  const info = dayInfo(date);
  const days = road(date, today);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current, c = el?.querySelector<HTMLElement>('[aria-current="date"]');
    if (el && c) el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.clientWidth) / 2, behavior: 'smooth' });
  }, [date, days.length]);

  const rel = date === today ? 'Today' : date === shift(today, 1) ? 'Tomorrow' : niceDate(date, { weekday: 'long' });
  const kind = KIND_LONG[info.kind];
  return (
    <section className="daynav" aria-label="Which day">
      <div className="dn-row">
        <button type="button" className="iconbtn" aria-label="Previous day" disabled={date <= today} onClick={() => onDate(shift(date, -1))}><Left /></button>
        <div className="dn-mid" aria-live="polite">
          <p className="dn-date"><b>{rel}</b> · {niceDate(date, { month: date === today ? 'long' : 'short', day: 'numeric' })}</p>
          <span className={`dn-kind k-${info.kind}`}>{kind}{isFlex(date) ? ' · flex day' : ''}</span>
        </div>
        <button type="button" className="iconbtn" aria-label="Next day" disabled={date >= max} onClick={() => onDate(shift(date, 1))}><Right /></button>
      </div>
      <EventLine info={info} />
      {days.length > 1 && (
        <div className="road" ref={strip} aria-label="Every day up to the weigh-in">
          {days.map(d => {
            const k = dayInfo(d).kind;
            const p = parseDate(d)!;
            return (
              <button key={d} type="button" className={`rd k-${k}${isFlex(d) ? ' flex' : ''}`} aria-current={d === date ? 'date' : undefined}
                aria-label={`${niceDate(d)}: ${KIND_LONG[k]}${isFlex(d) ? ', flex day' : ''}`} onClick={() => onDate(d)}>
                <span>{d === today ? 'Today' : p.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                <b className="tnum">{p.getDate()}</b>
                <i>{isFlex(d) ? 'Flex' : KIND_SHORT[k]}</i>
              </button>
            );
          })}
        </div>
      )}
      {date !== today && <button type="button" className="linkbtn" onClick={() => onDate(today)}>Back to today</button>}
    </section>
  );
}

/** The whole season, tap an event to jump to it. */
export function TeamSchedule({ today, onDate }: { today: string; onDate: (d: string) => void }) {
  return (
    <details className="sec sched">
      <summary><span className="h">Team schedule · {SEASON}</span></summary>
      <ol className="sched-list">
        {EVENTS.map(e => {
          const done = (e.end ?? e.start) < today;
          const go = e.start < today ? today : e.start;
          return (
            <li key={e.start} className={done ? 'done' : ''}>
              <button type="button" disabled={done} onClick={() => { onDate(go); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                <span className="sd tnum">{dateRange(e)}</span>
                <span className="sn">{eventTitle(e)}{e.note ? <small> · {e.note.toLowerCase()}</small> : null}</span>
                <span className="sw">{done ? 'Done' : e.start <= today ? 'Now' : `${daysBetween(today, e.start)} days`}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
