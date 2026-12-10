// Today: what kind of day it is, how much fuel is left, and each meal of the day: planned, eaten, or still open.
// A planned meal counts only once the wrestler eats it and taps "Ate this".
import type { CarbTiming } from '../lib/calc';
import { dayExtras, fmt, proteinBand, status } from '../lib/calc';
import type { DayPlan, eaten } from '../lib/dayplan';
import type { DayState } from '../state';
import type { ShownOption } from '../types';
import { addDays, isoDate, parseDate } from '../lib/profile';
import { dayNotes, eventTitle, KIND_LONG, niceDate, weighInFor, weighInWords } from '../lib/schedule';
import { clockRange, eventTime, LEVELS, toHM } from '../lib/mysched';
import { personalize } from '../lib/text';
import { FOOTER, LEAD_UP_DAYS, LEAD_UP_FIBER, LOW_SODIUM } from '../config';
import { RefuelCard } from './Refuel';
import { TotalsCard, WaterCard } from './PlanParts';
import { Calendar, Check, Flame, Left, Mark, Right } from './Icons';

export interface DayView {
  date: string; today: string; min: string; max: string;
  dp: DayPlan; ds: DayState;
  shown: ShownOption[][];                              // the options on screen, by meal
  planned: Record<string, ShownOption | undefined>;    // the planned (or eaten) option, by meal
  eat: ReturnType<typeof eaten>;
  timing: CarbTiming | null;
  phase: { before: number; after: number };
  nums: Parameters<typeof personalize>[1];
  isFlex: (d: string) => boolean;
  saltMg: number | null;                              // the optional salt cut's sodium limit today, if it's on
}

const r0 = Math.round;
const r1 = (n: number) => String(Math.round(n * 10) / 10);
const pct = (a: number, t: number) => `${t > 0 ? Math.min(100, (a / t) * 100) : 0}%`;
const shift = (iso: string, n: number) => isoDate(addDays(parseDate(iso)!, n));
const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
export const relDay = (date: string, today: string) =>
  date === today ? 'Today' : date === shift(today, 1) ? 'Tomorrow' : date === shift(today, -1) ? 'Yesterday' : niceDate(date, { weekday: 'long' });

function Mini({ label, cls, a, t, bigCut }: { label: string; cls: string; a: number; t: number; bigCut?: boolean }) {
  const st = status(a, t, bigCut != null ? proteinBand(t, bigCut) : undefined);
  return (
    <div className={`fm ${cls}`}>
      <span className="fm-l">{label}</span>
      <span className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={r0(t)} aria-valuenow={r0(a)}><i style={{ width: pct(a, t) }} /></span>
      <span className="fm-v tnum"><b className={a > 0 ? `st-${st}` : ''}>{fmt(a)}</b> / {fmt(t)} g</span>
    </div>
  );
}

export function Today({ v, streak, seen, onDate, onLog, onMeals, onAte, onUnlog, onWater, onReset, onFlex, onSeen }: {
  v: DayView; streak: number; seen: Record<string, boolean>;
  onDate: (d: string) => void; onLog: (slot?: string) => void; onMeals: (slot: string) => void; onAte: (slot: string) => void;
  onUnlog: (slot: string, id: string) => void; onWater: (d: number) => void; onReset: () => void; onFlex: () => void; onSeen: (k: string) => void;
}) {
  const { date, today, dp, ds, eat, timing, phase, nums } = v;
  const { info, day, slots, lean, targets } = dp;
  const canEat = date <= today;
  // fiber and sodium of the whole planned day, next to what's been eaten so far
  const plannedFs = dayExtras(slots, v.planned);
  const lowFiber = ['t3', 't2', 't1', 'dual', 'match'].includes(day.id);
  const leadUp = LEAD_UP_DAYS.includes(day.id);
  const left = eat.target.kcal - eat.totals.kcal;
  const done = (id: string) => !!ds.ate[id] || (ds.foods[id]?.length ?? 0) > 0;
  const next = date === today ? slots.find(sl => !done(sl.id)) : undefined;
  const pr = dp.practice;
  const e = info.event, n = info.next;
  const weighChip = e
    ? `${eventTitle(e)}${info.eventDays! > 1 ? ` · day ${info.eventDay} of ${info.eventDays}` : ''} · ${weighInWords(info.weighIn!)}`
    : n && n.days <= 7 ? `Weigh-in ${inDays(n.days)} · ${eventTitle(n.event)}` : '';

  // the one schedule cue: today's event, else today's practice, else the next weigh-in
  const cue = e
    ? { href: `#schedule/event/${encodeURIComponent(e.id ?? '')}`, text: weighChip, sub: e.time ? `Matches ${eventTime(e.time)}` : '' }
    : pr && pr.kind !== 'break' && pr.start
      ? { href: '#schedule', text: `Practice ${clockRange(pr.start, pr.end)}`, sub: n ? `Weigh-in ${inDays(n.days)} · ${eventTitle(n.event)}` : '' }
      : n ? { href: `#schedule/event/${encodeURIComponent(n.event.id ?? '')}`, text: `Weigh-in ${inDays(n.days)} · ${eventTitle(n.event)}`, sub: n.days > 7 ? `${niceDate(n.date)} · ${weighInWords(weighInFor(n.event, 0))}` : '' }
        : null;
  const overFiber = plannedFs.any && plannedFs.fiber > LEAD_UP_FIBER;
  const overSalt = v.saltMg != null && day.id !== 'dual' && plannedFs.any && plannedFs.Na > v.saltMg;

  return (
    <main className="app tabbed today">
      <header className="top">
        <div className="brand" aria-label="MatFuel"><Mark /><span className="wordmark" aria-hidden="true">mat<span>fuel</span></span></div>
        {streak > 0 && <span className="streak tnum" aria-label={`${streak}-day streak of eating your plan`}><Flame />{streak}-day streak</span>}
      </header>

      <section className="day-head" aria-label="Which day">
        <div className="dh-row">
          <button type="button" className="iconbtn" aria-label="Previous day" disabled={date <= v.min} onClick={() => onDate(shift(date, -1))}><Left /></button>
          <div className="dh-title" aria-live="polite">
            <h1>{relDay(date, today)}</h1>
            <span className="tnum">{niceDate(date, { weekday: date === today ? 'short' : undefined, month: 'short', day: 'numeric' })}</span>
          </div>
          <button type="button" className="iconbtn" aria-label="Next day" disabled={date >= v.max} onClick={() => onDate(shift(date, 1))}><Right /></button>
        </div>
        <div className="chips">
          <span className={`dn-kind k-${info.kind}`}>{KIND_LONG[info.kind]}</span>
          {v.isFlex(date) && <span className="pill flexpill">flex day</span>}
          {dp.extras.length > 0 && <span className="pill">+ extra training</span>}
          {date !== today && <button type="button" className="linkbtn" onClick={() => onDate(today)}>Back to today</button>}
        </div>
      </section>

      {dayNotes(info).map((t, i) => <p key={i} className="notice warn">{t}</p>)}

      <section className="card fuel" aria-labelledby="fuel-h">
        <h2 className="vh" id="fuel-h">{date === today ? 'Today’s fuel' : `Fuel on ${niceDate(date)}`}</h2>
        <div className="fuel-top">
          <p className="fuel-left"><b className="tnum">{fmt(Math.abs(left))}</b><span>{left >= 0 ? 'calories left' : 'calories over'}</span></p>
          <p className="fuel-of tnum">{fmt(eat.totals.kcal)} eaten<br />of {fmt(eat.target.kcal)}</p>
        </div>
        <div className="fuel-m">
          <Mini label="Protein" cls="m-protein" a={eat.totals.P} t={eat.target.P} bigCut={dp.base.bigCut} />
          <Mini label="Carbs" cls="m-carbs" a={eat.totals.C} t={eat.target.C} />
          <Mini label="Fat" cls="m-fat" a={eat.totals.F} t={eat.target.F} />
        </div>
        {leadUp && (
          <p className={`fine fs-note${overFiber ? ' warn' : ''}`}>
            {day.id === 'dual' ? 'Low-fiber until you weigh in' : 'Low-fiber day'}: under {LEAD_UP_FIBER} g · so far {r1(eat.extras.fiber)} g{overFiber ? `. Your planned day has ${r1(plannedFs.fiber)} g; pick lower-fiber meals (listed first).` : ''}
          </p>
        )}
        {v.saltMg != null && (
          <p className={`fine fs-note${overSalt ? ' warn' : ''}`}>
            {day.id === 'dual' ? 'Lower salt until you weigh in (your choice).' : <>Lower salt (your choice): under about {fmt(v.saltMg)} mg sodium · so far {fmt(eat.extras.Na)} mg.</>} Never cut water.
          </p>
        )}
        <details className="fuel-more">
          <summary>All the numbers</summary>
          <TotalsCard bare title="All the numbers" totals={eat.totals} target={eat.target} timing={timing} phase={phase} bigCut={dp.base.bigCut}
            extras={eat.extras} lowFiber={lowFiber} saltMg={v.saltMg} />
          {plannedFs.any && <p className="fine tnum">Planned day: {r1(plannedFs.fiber)} g fiber · {fmt(plannedFs.Na)} mg sodium.</p>}
        </details>
      </section>

      <section className="sec" aria-labelledby="yd-h">
        <div className="sec-head">
          <h2 className="h" id="yd-h">{date === today ? 'Meals today' : 'Meals'}</h2>
          <a className="linkbtn" href="#meals">{canEat ? 'Plan meals' : 'Plan ahead'}</a>
        </div>
        <ul className="yd">
          {slots.map(slot => {
            const o = v.planned[slot.id];
            const ate = !!ds.ate[slot.id];
            const foods = ds.foods[slot.id] ?? [];
            const fk = foods.reduce((a, f) => a + f.kcal, 0);
            const kc = (ate && o ? o.macros.kcal * slot.mult : 0) + fk;
            const when = slot.at ?? slot.time;
            if (next && slot.id === next.id) {
              return (
                <li key={slot.id} className="upnext">
                  <p className="un-h">Up next · {slot.label} · {when}</p>
                  {o ? (
                    <>
                      <div className="un-meal">
                        <button type="button" className="un-name" onClick={() => onMeals(slot.id)}>{o.name}</button>
                        <span className="kc tnum">{fmt(o.macros.kcal * slot.mult)} cal</span>
                      </div>
                      <p className="un-sub tnum"><span className="st-tag st-planned">Planned</span> {r0(o.macros.P * slot.mult)}P · {r0(o.macros.C * slot.mult)}C · {r0(o.macros.F * slot.mult)}F{slot.mult > 1 ? ` · counts ×${slot.mult}` : ''}</p>
                    </>
                  ) : <p className="un-sub">Nothing planned yet. Pick a meal, or log what you ate.</p>}
                  <div className={`un-btns${o ? '' : ' two'}`}>
                    {o
                      ? <button type="button" className="btn primary" onClick={() => onAte(slot.id)}><Check />Ate this</button>
                      : <button type="button" className="btn primary" onClick={() => onMeals(slot.id)}>Pick a meal</button>}
                    {o && <button type="button" className="btn ghost" onClick={() => onMeals(slot.id)}>Swap</button>}
                    <button type="button" className="btn ghost" onClick={() => onLog(slot.id)}>Other food</button>
                  </div>
                  {o && !seen.ateTip && (
                    <div className="tipnote" role="note">
                      <span><b>Heads up:</b> a planned meal doesn’t count until you eat it and tap <b>Ate this</b>.</span>
                      <button type="button" className="btn ghost sm" onClick={() => onSeen('ateTip')}>Got it</button>
                    </div>
                  )}
                </li>
              );
            }
            // status in words (never color alone): Eaten, Logged, Planned, or nothing yet
            const tag = ate && o ? 'Eaten' : foods.length ? 'Logged' : o ? 'Planned' : canEat ? 'Not logged' : 'Not planned';
            const name = o && (ate || !foods.length) ? o.name : '';
            return (
              <li key={slot.id} className={`yd-row${ate || foods.length ? ' done' : ''}`}>
                <div className="yd-line">
                  {canEat
                    ? <button type="button" className={`yd-check${!ate && foods.length ? ' has' : ''}`} aria-pressed={ate} onClick={() => (o ? onAte(slot.id) : onLog(slot.id))}
                        aria-label={o ? (ate ? `${slot.label}: eaten. Tap to undo` : `I ate ${o.name} for ${slot.label}`) : foods.length ? `${slot.label}: food logged. Log more` : `Log food for ${slot.label}`}><Check /></button>
                    : <span className="yd-check off" aria-hidden="true" />}
                  <button type="button" className="yd-main" onClick={() => onMeals(slot.id)} aria-label={`${slot.label}, ${when}. ${tag}${name ? `: ${name}` : ''}. Open meal ideas`}>
                    <span className="yd-l"><b>{slot.label}</b> <span>· {when}</span></span>
                    <span className="yd-s"><span className={`st-tag st-${tag.split(' ')[0].toLowerCase()}`}>{tag}</span>{name ? ` ${name}` : ''}</span>
                  </button>
                  <span className={`yd-k tnum${kc ? '' : ' plan'}`}>{kc ? fmt(kc) : o ? fmt(o.macros.kcal * slot.mult) : ''}</span>
                </div>
                {foods.length > 0 && (
                  <ul className="yd-foods">
                    {foods.map(f => (
                      <li key={f.id}>
                        <span>{f.name}{f.amount ? <span className="sub"> · {f.amount}</span> : null}{f.src === 'munchmark' ? <span className="sub"> · from Munchmark</span> : null}</span>
                        <span className="tnum">{fmt(f.kcal)}</span>
                        <button type="button" className="xbtn" aria-label={`Remove ${f.name}`} onClick={() => onUnlog(slot.id, f.id)}>×</button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        {canEat && <button type="button" className="btn ghost wide" onClick={() => onLog()}>+ Log other food</button>}
      </section>

      {e && (
        <details className="card refuel-wrap">
          <summary><span><b>Refuel after weigh-in</b><small>Water and a little salt first, then about 1 g of carbs a minute</small></span></summary>
          <RefuelCard key={`${date}-${e.id ?? ''}`} bare weighIn={e.weighTimes?.[(info.eventDay ?? 1) - 1]} firstMatch={toHM(e.time)} />
        </details>
      )}

      <WaterCard oz={ds.water} target={dp.waterTarget} why={personalize(day.water.why, nums)} onAdd={onWater} />

      {cue && (
        <a className="cue" href={cue.href}>
          <Calendar width={22} height={22} />
          <span className="cue-t"><b>{cue.text}</b>{cue.sub && <small>{cue.sub}</small>}</span>
          <Right width={18} height={18} />
        </a>
      )}

      <details className="sec more">
        <summary><span className="h">More about {date === today ? 'today' : 'this day'} · {day.title}</span></summary>
        {dp.extras.length > 0 && (
          <p className="notice good"><b>Extra training:</b> {dp.extras.map(x => `${x.type.toLowerCase()} ${x.min} min (${LEVELS[x.level].toLowerCase()})`).join(', ')}.
            {' '}About {fmt(dp.extraKcal)} more calories and {dp.extras.reduce((a, x) => a + x.water, 0)} oz more water today, so it doesn’t eat into your weight plan.</p>
        )}
        {lean.role === 'flex' && (
          <p className="notice good"><b>Flex day:</b> about {fmt(lean.week.bonus)} more calories than usual ({fmt(targets.kcal)} today), paid for by eating {lean.week.cut} fewer on the other days this week. Enjoy it with friends and family, and still get your protein in.</p>
        )}
        {lean.role === 'cut' && lean.week.flex && (
          <p className="notice"><b>Leniency:</b> {lean.week.cut} fewer calories today ({fmt(targets.kcal)}) so your flex day, {niceDate(lean.week.flex)}, can have about {fmt(lean.week.bonus)} more.
            {lean.week.flexible.includes(date) && <> <button type="button" className="linkbtn inline" onClick={onFlex}>Make this my flex day this week</button></>}
          </p>
        )}
        {leadUp && <p className="fine">{day.id === 'dual' ? 'Keep fiber low until you weigh in.' : `Low-fiber days are the 3 days before weigh-in: under ${LEAD_UP_FIBER} g of fiber a day.`}{v.saltMg == null ? ' Keep salt normal.' : ''}</p>}
        {v.saltMg != null && (
          <div className="fine">
            <p>{day.id === 'dual' ? 'Lower salt until you weigh in: breakfast and lunch with no added salt' : 'No added salt today'}; pick low-sodium sauces and seasonings. Keep drinking your normal water; never cut it. Salt goes right back in after weigh-in.</p>
            <details className="opt-more"><summary>Low-sodium sauces and seasonings</summary>
              <p><b>Sauces:</b> {LOW_SODIUM.sauces}.</p><p><b>Seasonings:</b> {LOW_SODIUM.seasonings}.</p></details>
          </div>
        )}
        {v.saltMg == null && lowFiber && <p className="fine">After weigh-in, keep fiber and fat low until you’re done wrestling. Keep salt normal.</p>}
        <p className="fine">Only meals you’ve eaten count. Planned ones count once you tap <b>Ate this</b>.</p>
        <p className="notice">{personalize(day.why, nums)}</p>
        <ul className="tips">{day.tips.map((t, i) => <li key={i}>{personalize(t, nums)}</li>)}</ul>
        <div className="day-foot">
          <button type="button" className="linkbtn" onClick={onReset}>Reset this day</button>
          <span className="fine">Clears what’s planned, eaten and logged, and water.</span>
        </div>
      </details>
      <p className="foot">{FOOTER}</p>
    </main>
  );
}
