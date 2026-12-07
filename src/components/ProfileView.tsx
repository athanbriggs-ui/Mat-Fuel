// Everything from onboarding plus the numbers behind the plan, all editable.
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import type { Profile } from '../types';
import type { Theme } from '../state';
import { clampSplit, computeTargets } from '../lib/profile';
import { fmt } from '../lib/calc';
import { RANGES, RULES } from '../config';
import { AiBox, AvoidField, FavoritePicker, GoalPicker, TasteSeg, WeightFields, weightDraft, weightErrors, type WeightDraft } from './Pickers';
import { Left } from './Icons';
import { LeniencyField } from './Leniency';
import { ReminderEditor, TEAM_REMINDERS, cleanReminders } from './Reminders';
import { ShareBox } from './ShareBox';
import { shareAvailable } from '../lib/share';

type NumKey = 'kcal' | 'P' | 'C' | 'F' | 'waterOz';
const LIMITS: Record<NumKey, [number, number]> = { kcal: [RULES.kcalFloor, 6000], P: [40, 300], C: [50, 800], F: [20, 200], waterOz: [32, 250] };
const toStr = (n: number | undefined) => (n == null ? '' : String(n));
type Macro = 'P' | 'C' | 'F';
const MACROS: Macro[] = ['P', 'C', 'F'];
const PCT_LIMITS: Record<Macro, [number, number]> = { P: [10, 50], C: [10, 75], F: [10, 50] };
const per = (k: Macro) => (k === 'F' ? 9 : 4);
const shareOf = (k: Macro, g: number, kcal: number) => (kcal > 0 ? Math.round((g * per(k) * 100) / kcal) : 0);

export function ProfileView({ profile, onSave, onBack, theme, onTheme, onStartOver, shareStatus, focus }: {
  profile: Profile; onSave: (p: Profile) => void; onBack: () => void; theme: Theme; onTheme: (t: Theme) => void; onStartOver: () => void;
  shareStatus: { at?: string; err?: string }; focus?: string;   // the section to open on (its heading's id)
}) {
  useEffect(() => {
    const el = focus ? document.getElementById(focus) : null;
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 });
  }, [focus]);
  const [p, setP] = useState<Profile>(profile);
  const [w, setW] = useState<WeightDraft>(weightDraft(profile));
  const [nums, setNums] = useState<Record<NumKey, string>>({
    kcal: toStr(profile.custom.kcal), waterOz: toStr(profile.custom.waterOz),
    P: toStr(profile.custom.P ?? profile.customPct?.P), C: toStr(profile.custom.C ?? profile.customPct?.C), F: toStr(profile.custom.F ?? profile.customPct?.F),
  });
  // each macro can be typed as grams or as a % of calories
  const [units, setUnits] = useState<Record<Macro, 'g' | '%'>>(() => {
    const u = (k: Macro) => (profile.custom[k] == null && profile.customPct?.[k] != null ? '%' : 'g');
    return { P: u('P'), C: u('C'), F: u('F') };
  });
  const [split, setSplit] = useState(profile.carbSplit);

  const numErr = (k: NumKey) => {
    const s = nums[k].trim();
    if (!s) return '';
    const n = Number(s), [lo, hi] = k !== 'kcal' && k !== 'waterOz' && units[k] === '%' ? PCT_LIMITS[k] : LIMITS[k];
    return Number.isFinite(n) && n >= lo && n <= hi ? '' : `Use ${lo}–${hi}, or leave it empty for auto.`;
  };
  const wErr = weightErrors(w);
  const pcts = MACROS.filter(k => units[k] === '%' && nums[k].trim() && !numErr(k)).map(k => Number(nums[k]));
  const pctSum = pcts.reduce((a, b) => a + b, 0);
  const pctErr = pcts.length === 3 && Math.abs(pctSum - 100) > 1 ? `Your percentages add up to ${pctSum}%. Make them add up to 100%, or leave one empty to fill the rest.`
    : pcts.length < 3 && pctSum > 90 ? `Your percentages already add up to ${pctSum}%, which leaves too little for the rest.` : '';
  const errors = [...wErr, ...(['kcal', 'P', 'C', 'F', 'waterOz'] as NumKey[]).map(numErr).filter(Boolean), ...(pctErr ? [pctErr] : []),
    ...(p.share.on && !p.share.name.trim() ? ['Add your name for your coach, or stop sharing.'] : [])];

  const draft = useMemo((): Profile => {
    const custom: Profile['custom'] = {};
    const customPct: NonNullable<Profile['customPct']> = {};
    (Object.keys(nums) as NumKey[]).forEach(k => {
      const s = nums[k].trim();
      if (!s || numErr(k)) return;
      if (k !== 'kcal' && k !== 'waterOz' && units[k] === '%') { if (!pctErr) customPct[k] = Math.round(Number(s)); }
      else custom[k] = Math.round(Number(s));
    });
    const ok = !wErr.length;
    return { ...p, custom, customPct, carbSplit: split, reminders: cleanReminders(p.reminders), share: { ...p.share, name: p.share.name.trim() },
      weight: ok ? +w.weight : profile.weight, goalWeight: ok ? +w.goalWeight : profile.goalWeight, goalDate: ok ? w.goalDate : profile.goalDate };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, w, nums, split, units]);
  const t = computeTargets(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);

  const setNum = (k: NumKey) => (e: ChangeEvent<HTMLInputElement>) => setNums({ ...nums, [k]: e.target.value });
  // two taps instead of confirm(): works in every browser and app frame
  const [leaveArmed, setLeaveArmed] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const back = () => { if (!dirty || leaveArmed) onBack(); else setLeaveArmed(true); };
  const save = () => { if (!errors.length) { onSave(draft); onBack(); } };
  const numField = (k: NumKey, label: string, unit: string, auto: number) => (
    <div className="field">
      <label htmlFor={`n-${k}`}>{label}</label>
      <div className="unit"><input id={`n-${k}`} type="number" inputMode="numeric" placeholder={`${auto} (auto)`} value={nums[k]} onChange={setNum(k)} /><em>{unit}</em></div>
      {numErr(k) && <span className="hint" style={{ color: 'var(--warn)' }}>{numErr(k)}</span>}
    </div>
  );
  // switching g ↔ % converts what's typed, so the number means the same amount
  const setUnit = (k: Macro, u: 'g' | '%') => {
    if (units[k] === u) return;
    const s = nums[k].trim();
    if (s && !numErr(k)) {
      const n = Number(s);
      setNums({ ...nums, [k]: String(u === '%' ? shareOf(k, n, t.kcal) : Math.round((t.kcal * n) / 100 / per(k))) });
    }
    setUnits({ ...units, [k]: u });
  };
  const macroField = (k: Macro, label: string) => {
    const auto = units[k] === '%' ? `${shareOf(k, t[k], t.kcal)}%` : `${t.auto[k]}`;
    return (
      <div className="field">
        <label htmlFor={`n-${k}`}>{label}</label>
        <div className="unit">
          <input id={`n-${k}`} type="number" inputMode="numeric" placeholder={`${auto} (auto)`} value={nums[k]} onChange={setNum(k)} />
          <span className="seg mini" role="group" aria-label={`${label} in grams or percent`}>
            {(['g', '%'] as const).map(u => <button key={u} type="button" aria-pressed={units[k] === u} onClick={() => setUnit(k, u)}>{u}</button>)}
          </span>
        </div>
        {numErr(k) && <span className="hint" style={{ color: 'var(--warn)' }}>{numErr(k)}</span>}
      </div>
    );
  };

  return (
    <main className="app no-bar">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to Me" onClick={back}><Left /></button>
        <h1>My plan</h1>
      </div>
      {leaveArmed && dirty && <p className="notice warn" role="alert">You have changes that aren’t saved. Tap back again to leave without them, or tap Save changes.</p>}

      <section className="psec" aria-labelledby="ps-weight">
        <h2 className="h" id="ps-weight">Weight and goal</h2>
        <WeightFields value={w} onChange={setW} base={p} />
      </section>

      <section className="psec" aria-labelledby="ps-targets">
        <h2 className="h" id="ps-targets">Daily targets</h2>
        <p className="fine">Calories are worked out from your weight: about {fmt(t.maintenance)} to hold steady ({RULES.maintenancePerLb} per lb, a rough estimate for an in-season wrestler). Protein, carbs and fat are shares of those calories, the same as the base plan: about {Math.round(RULES.proteinShare * 100)}% protein, {100 - Math.round(RULES.proteinShare * 100) - Math.round(RULES.fatShare * 100)}% carbs, {Math.round(RULES.fatShare * 100)}% fat, so they move when your calories do. Leave a box empty to use the auto number, or type your own as grams (g) or a percent (%) if your coach or a dietitian gave you one.</p>
        <div className="grid2">
          {numField('kcal', 'Calories', 'kcal', t.auto.kcal)}
          {macroField('P', 'Protein')}
          {macroField('C', 'Carbs')}
          {macroField('F', 'Fat')}
        </div>
        <p className="mathline tnum">{t.P}×4 + {t.C}×4 + {t.F}×9 = <b>{fmt(t.kcal)} kcal</b> · {shareOf('P', t.P, t.kcal)}% / {shareOf('C', t.C, t.kcal)}% / {shareOf('F', t.F, t.kcal)}%{t.filled === 'C' ? ' (carbs set to fit your calories)' : t.filled === 'F' ? ' (fat set to fit your calories)' : ''}</p>
        <p className="fine">The plan never goes under {fmt(t.floor)} calories for you.</p>
      </section>

      <section className="psec" aria-labelledby="ps-lean">
        <h2 className="h" id="ps-lean">Leniency</h2>
        <LeniencyField value={p.leniency} onChange={leniency => setP({ ...p, leniency })} t={t} />
      </section>

      <section className="psec" aria-labelledby="ps-water">
        <h2 className="h" id="ps-water">Water and carb timing</h2>
        {numField('waterOz', 'Water baseline (rest day)', 'oz', t.auto.waterOz)}
        <div className="field">
          <label htmlFor="split">Carbs before practice: <b className="tnum">{split}% / {100 - split}% after</b></label>
          <input id="split" type="range" min={RANGES.carbsBefore.low} max={RANGES.carbsBefore.high} step={5} value={clampSplit(split)} onChange={e => setSplit(Number(e.target.value))} />
          <span className="hint">Anywhere from 60:40 to 70:30 counts as on target; this sets where your meals aim. It assumes practice is in the afternoon or evening.</span>
        </div>
      </section>

      <section className="psec" aria-labelledby="ps-food">
        <h2 className="h" id="ps-food">Food</h2>
        <FavoritePicker value={p.favorites} onChange={favorites => setP({ ...p, favorites })} />
        <AvoidField value={p.avoid} onChange={avoid => setP({ ...p, avoid })} />
        <span className="lbl">Sweet or savory?</span>
        <TasteSeg value={p.taste} onChange={taste => setP({ ...p, taste })} />
        <span className="lbl">Goals</span>
        <GoalPicker value={p.goals} onChange={goals => setP({ ...p, goals })} note={p.goalNote} onNote={goalNote => setP({ ...p, goalNote })} />
      </section>

      <section className="psec" aria-labelledby="ps-remind">
        <h2 className="h" id="ps-remind">Reminders when you open the app</h2>
        <p className="fine">You’ll always see the team’s two:</p>
        <ol className="greet-list small">{TEAM_REMINDERS.map(r => <li key={r}>{r}</li>)}</ol>
        <ReminderEditor value={p.reminders} onChange={reminders => setP({ ...p, reminders })} />
      </section>

      <section className="psec" aria-label="AI meal ideas" id="ps-ai">
        <AiBox value={p.ai} onChange={ai => setP({ ...p, ai })} />
      </section>

      {shareAvailable() && (
        <section className="psec" aria-labelledby="ps-share" id="ps-share-sec">
          <ShareBox value={p.share} onChange={share => setP({ ...p, share })} teamCode={p.ai.code} saved={profile.share} status={shareStatus} />
        </section>
      )}

      <section className="psec" aria-labelledby="ps-look">
        <h2 className="h" id="ps-look">Light or dark</h2>
        <div className="seg" role="group" aria-labelledby="ps-look">
          {(['auto', 'light', 'dark'] as Theme[]).map(x => (
            <button key={x} type="button" aria-pressed={theme === x} onClick={() => onTheme(x)}>{x === 'auto' ? 'Auto' : x === 'light' ? 'Light' : 'Dark'}</button>
          ))}
        </div>
      </section>

      <div className="ob-actions solo">
        {errors.length > 0 && dirty && <p className="err" role="alert">{errors[0]}</p>}
        <button type="button" className="btn primary wide" onClick={save} disabled={!dirty || errors.length > 0}>{dirty ? 'Save changes' : 'Saved'}</button>
      </div>

      <section className="psec" aria-labelledby="ps-reset">
        <h2 className="h" id="ps-reset">Start over</h2>
        <p className="fine">Clears your answers, picks and water on this phone and asks the questions again.</p>
        <button type="button" className="btn danger" onClick={() => { if (resetArmed) onStartOver(); else setResetArmed(true); }}>{resetArmed ? 'Tap again to clear everything' : 'Start over'}</button>
        {resetArmed && <button type="button" className="linkbtn" onClick={() => setResetArmed(false)}>Keep my plan</button>}
      </section>
    </main>
  );
}
