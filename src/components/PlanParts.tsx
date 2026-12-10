import type { Macros, ShownOption } from '../types';
import type { Band, CarbTiming, Status } from '../lib/calc';
import { band, bandText, fmt, lightestFirst, lowestFiberFirst, proteinBand, status } from '../lib/calc';
import { LEAD_UP_DAYS } from '../config';
import { RANGES } from '../config';
import type { ScaledSlot } from '../lib/scale';
import type { Targets } from '../lib/profile';
import { prettyDate } from '../lib/profile';
import { APP_TAGLINE } from '../config';
import { Carousel } from './Carousel';
import { Jar, Mark, Person, Recycle, Sparkle } from './Icons';

const r0 = Math.round;
const pct = (a: number, t: number) => `${t > 0 ? Math.min(100, (a / t) * 100) : 0}%`;

export function TopBar({ onProfile, profileOpen, onPantry, pantryCount = 0 }: { onProfile?: () => void; profileOpen?: boolean; onPantry?: () => void; pantryCount?: number }) {
  return (
    <header className="top">
      <div className="brand" aria-label="MatFuel">
        <Mark />
        <span className="wordmark" aria-hidden="true">mat<span>fuel</span></span>
      </div>
      <div className="top-btns">
        {onPantry && (
          <button type="button" className="btn ghost sm pantry-btn" onClick={onPantry} aria-label={`Pantry${pantryCount ? `, ${pantryCount} items` : ''}`}>
            <Jar />Pantry{pantryCount > 0 && <span className="count-badge tnum">{pantryCount}</span>}
          </button>
        )}
        {onProfile && (
          <button type="button" className="iconbtn" aria-label="Profile and settings" aria-expanded={profileOpen} onClick={onProfile}><Person /></button>
        )}
      </div>
    </header>
  );
}

export function Header({ t, weight, goalWeight, goalDate }: { t: Targets; weight: number; goalWeight: number; goalDate: string }) {
  return (
    <section className="head" aria-label="Your numbers">
      <h1>Your meal plan</h1>
      <p>{APP_TAGLINE}: pick one option for each meal and the tracker adds it up.</p>
      <div className="chips one">
        <span className="chip fill">{weight} lb now</span>
        <span className="chip fill">Goal {goalWeight} lb{goalDate ? ` by ${prettyDate(goalDate)}` : ''}</span>
        <span className="chip">{fmt(t.kcal)} kcal</span>
        <span className="chip">{t.P}P · {t.C}C · {t.F}F</span>
        <span className="chip">{t.waterOz} oz water</span>
        <span className="chip">{t.split}/{100 - t.split} carbs</span>
      </div>
    </section>
  );
}

const SPLIT = `${RANGES.carbsBefore.low}–${RANGES.carbsBefore.high}%`;

function MacroRow({ label, cls, actual, target, unit, b = band(target), note }: {
  label: string; cls: string; actual: number; target: number; unit: string; b?: Band; note?: string;
}) {
  const st = status(actual, target, b);
  return (
    <div className={cls}>
      <div className="mrow-top">
        <b><i className="mdot" />{label}</b>
        <span className="tnum"><span className={`st-${st}`}>{fmt(actual)}</span> / {fmt(target)}{unit}</span>
      </div>
      {note && <span className="mnote tnum">{note}</span>}
      <span className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={r0(target)} aria-valuenow={r0(actual)}><i style={{ width: pct(actual, target) }} /></span>
    </div>
  );
}

const r1 = (n: number) => String(Math.round(n * 10) / 10);

export function TotalsCard({ totals, target, timing, phase, bigCut, onReset, extras, lowFiber, saltMg, title = 'Today\'s totals', bare }: {
  totals: Macros; target: Macros; timing: CarbTiming | null; phase: { before: number; after: number }; bigCut: boolean; onReset?: () => void;
  extras?: { fiber: number; Na: number; missing: number; any: boolean }; lowFiber?: boolean; saltMg?: number | null; title?: string; bare?: boolean;
}) {
  const pb = proteinBand(target.P, bigCut);
  const left = target.kcal - totals.kcal;
  return (
    <section className="sec" aria-labelledby={bare ? undefined : 'totals-h'} aria-label={bare ? title : undefined}>
      {!bare && (
        <div className="sec-head">
          <h2 className="h" id="totals-h">{title}</h2>
          {onReset && <button type="button" className="linkbtn" onClick={onReset}>Reset day</button>}
        </div>
      )}
      {!bare && <p className="big tnum"><b>{fmt(totals.kcal)}</b><span>of {fmt(target.kcal)} kcal · {left >= 0 ? `${fmt(left)} left` : `${fmt(-left)} over`}</span></p>}
      <div className="mrows">
        <MacroRow label="Calories" cls="m-kcal" actual={totals.kcal} target={target.kcal} unit="" />
        <MacroRow label="Protein" cls="m-protein" actual={totals.P} target={target.P} unit=" g" b={pb}
          note={`On target: ${bandText(pb)} g${bigCut ? ' (you’re coming down big: no more than about 4 g under)' : ''}`} />
        <MacroRow label="Carbs" cls="m-carbs" actual={totals.C} target={target.C} unit=" g" />
        <MacroRow label="Fat" cls="m-fat" actual={totals.F} target={target.F} unit=" g" />
      </div>
      {extras && (
        <div className="extras" role="group" aria-label="Fiber and sodium">
          <p className="extras-row tnum">
            <span><b>Fiber</b> {extras.any ? `${r1(extras.fiber)} g` : '–'}</span>
            <span><b>Sodium</b> {extras.any ? `${fmt(extras.Na)} mg` : '–'}</span>
          </p>
          <p className="fine">
            {lowFiber ? 'Low-fiber day: this number should stay well under a normal day’s. ' : ''}
            {saltMg != null ? `Lower-salt day (your choice): under about ${fmt(saltMg)} mg. Water stays normal.` : 'Keep salt normal.'}{extras.missing ? ` ${extras.missing} eaten meal${extras.missing > 1 ? 's don’t' : ' doesn’t'} have fiber and sodium numbers, so ${extras.missing > 1 ? 'they aren’t' : 'it isn’t'} counted.` : ''}
          </p>
        </div>
      )}
      {timing && (
        <div className="timing">
          <div className="mrow-top">
            <b>Carb timing</b>
            <span className={`tnum st-${timing.any ? (timing.ok ? 'ok' : 'under') : 'neutral'}`}>
              {timing.any ? `${r0(timing.beforePct)}/${r0(timing.afterPct)}` : '–'} <span className="sub">on target: {SPLIT} before</span>
            </span>
          </div>
          <div className="ttrack" role="img" aria-label={`Carbs before practice ${r0(timing.beforePct)} percent; on target from ${SPLIT}`}>
            <i className="tb" style={{ width: `${timing.any ? timing.beforePct : 0}%` }} />
            <i className="ta" style={{ width: `${timing.any ? timing.afterPct : 0}%` }} />
            <span className="tband" style={{ left: `${RANGES.carbsBefore.low}%`, width: `${RANGES.carbsBefore.high - RANGES.carbsBefore.low}%` }} />
          </div>
          <div className="tline tnum">
            <span>Before practice: <b>{r0(timing.before)} g</b> <span className="sub">/ {r0(phase.before)}</span></span>
            <span>After: <b>{r0(timing.after)} g</b> <span className="sub">/ {r0(phase.after)}</span></span>
          </div>
        </div>
      )}
    </section>
  );
}

export function MealSection({ dayId, slot, options: given, selected, ate, canEat, onPlan, onAte, onRecycle, onCustom, busy, msg, canAi, pantryOnly, onAnyFood, season, onSeason, isSaved, onSave }: {
  dayId: string; slot: ScaledSlot; options: ShownOption[]; selected?: string; ate: boolean; canEat: boolean;
  onPlan: (key: string) => void; onAte: (key: string) => void; onRecycle: () => void; onCustom: () => void; busy: boolean; msg?: string; canAi: boolean;
  pantryOnly?: boolean; onAnyFood?: () => void;
  season?: Record<string, string>; onSeason?: (key: string, id: string) => void;
  isSaved?: (o: ShownOption) => boolean; onSave?: (o: ShownOption) => void;
}) {
  const t = slot.target, m = slot.mult;
  const headId = `meal-${dayId}-${slot.id}`;
  const options = slot.light ? lightestFirst(given) : LEAD_UP_DAYS.includes(dayId) ? lowestFiberFirst(given) : given;
  return (
    <section className="meal" aria-labelledby={headId}>
      <div className="meal-head">
        <div>
          <h3 className="meal-title" id={headId}>{slot.label}</h3>
          <span className="meal-time">{slot.time}{slot.at ? ` · ${slot.at}` : ''}</span>
        </div>
        <button type="button" className={`btn ghost sm recycle${busy ? ' busy' : ''}`} onClick={onRecycle} disabled={busy}
          aria-label={`New options for ${slot.label}`}>
          {canAi ? <Sparkle /> : <Recycle />}{busy ? 'Finding…' : 'New options'}
        </button>
      </div>
      <div className="chips one">
        {slot.phase && <span className={`pill ${slot.phase}`}>{slot.phase === 'before' ? 'before practice' : 'after practice'}</span>}
        {slot.light && <span className="pill light" title="Foods that weigh little for their calories. Same calories, same water.">light on the scale</span>}
        {m > 1 && <span className="pill x2">counts ×{m}</span>}
        <span className="chip tchip tnum">Target <span className="p">{r0(t.P * m)}P</span> · <span className="c">{r0(t.C * m)}C</span> · <span className="f">{r0(t.F * m)}F</span></span>
      </div>
      <p className="meal-why"><b>Why this meal:</b> {slot.why}</p>
      {options.length > 0
        ? <Carousel options={options} selected={selected} ate={ate} canEat={canEat} onPlan={onPlan} onAte={onAte} season={season} onSeason={onSeason} isSaved={isSaved} onSave={onSave} label={`${slot.label} options`} resetKey={`${dayId}:${options.map(o => o.key).join(',')}`} />
        : pantryOnly
          ? <p className="notice warn meal-msg">Nothing in your pantry makes this meal yet. {canAi ? 'Tap New options to ask Gemini for one from your pantry, add' : 'Add'} foods in Pantry, or{' '}
              <button type="button" className="linkbtn inline" onClick={onAnyFood}>show ideas with any foods</button>.</p>
          : <p className="notice warn meal-msg">No built-in options fit your food list for this meal.{canAi ? ' Tap New options for AI ideas.' : ''}</p>}
      {msg && <p className="notice meal-msg" role="status">{msg}</p>}
      <button type="button" className="linkbtn addown" onClick={onCustom} aria-label={`Add your own meal for ${slot.label}`}>+ Add your own meal</button>
    </section>
  );
}

export function WaterCard({ oz, target, why, onAdd }: { oz: number; target: number; why: string; onAdd: (d: number) => void }) {
  const done = oz >= target;
  return (
    <section className={`sec water${done ? ' done' : ''}`} aria-labelledby="water-h">
      <h2 className="h" id="water-h">Water</h2>
      <p className="big water-big tnum"><b>{oz}</b><span>/ {target} oz{done ? ' · done' : ''}</span></p>
      <span className="bar" role="progressbar" aria-label="Water" aria-valuemin={0} aria-valuemax={target} aria-valuenow={oz}><i style={{ width: pct(oz, target) }} /></span>
      <div className="row3">
        <button type="button" className="btn ghost" onClick={() => onAdd(8)}>+8 oz</button>
        <button type="button" className="btn ghost" onClick={() => onAdd(16)}>+16 oz</button>
        <button type="button" className="btn ghost" onClick={() => onAdd(-8)} disabled={oz <= 0}>−8 oz</button>
      </div>
      <details className="why-more"><summary>Why {target} oz</summary><p className="notice">{why}</p></details>
    </section>
  );
}

const ST_WORD: Record<Status, string> = { ok: 'on target', under: 'under', over: 'over', neutral: 'nothing picked' };

export function BottomBar({ totals, target, timing, bigCut }: { totals: Macros; target: Macros; timing: CarbTiming | null; bigCut: boolean }) {
  const cell = (label: string, a: number, t: number, aria: string, b?: Band) => {
    const st = status(a, t, b);
    return (
      <div className="mcell" aria-label={`${aria}: ${r0(a)} of ${r0(t)}, ${ST_WORD[st]}`}>
        <span>{label}</span>
        <b className={`tnum st-${st}`}>{fmt(a)}</b>
        <small className="tnum">/ {fmt(t)}</small>
      </div>
    );
  };
  return (
    <div className="mbar" role="region" aria-label="Day totals">
      <div className="mbar-in">
        {cell('Cal', totals.kcal, target.kcal, 'Calories')}
        {cell('P', totals.P, target.P, 'Protein grams', proteinBand(target.P, bigCut))}
        {cell('C', totals.C, target.C, 'Carb grams')}
        {cell('F', totals.F, target.F, 'Fat grams')}
        {timing && (
          <div className="mcell" aria-label={`Carb split ${r0(timing.beforePct)} before, ${r0(timing.afterPct)} after; on target from ${SPLIT} before`}>
            <span>Split</span>
            <b className={`tnum st-${timing.any ? (timing.ok ? 'ok' : 'under') : 'neutral'}`}>{timing.any ? `${r0(timing.beforePct)}/${r0(timing.afterPct)}` : '–'}</b>
            <small className="tnum">{RANGES.carbsBefore.low}–{RANGES.carbsBefore.high}</small>
          </div>
        )}
      </div>
    </div>
  );
}
