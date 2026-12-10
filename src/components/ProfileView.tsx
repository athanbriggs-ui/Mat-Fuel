// Me's settings pages: everything from onboarding plus the numbers behind the plan, one short page per topic, each saving as you go.
import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react';
import type { Profile } from '../types';
import type { Theme } from '../state';
import { clampSplit, computeTargets } from '../lib/profile';
import { fmt } from '../lib/calc';
import { MACRO_RANGES, RANGES, RULES, SALT_CUT } from '../config';
import { AiBox, AvoidField, FavoritePicker, GoalPicker, TasteSeg, WeightFields, weightDraft, weightErrors, type WeightDraft } from './Pickers';
import { Left } from './Icons';
import { LeniencyField } from './Leniency';
import { ReminderEditor, TEAM_REMINDERS, cleanReminders } from './Reminders';
import { ShareBox } from './ShareBox';
import { shareAvailable } from '../lib/share';
import type { MePage } from '../lib/route';

type NumKey = 'kcal' | 'P' | 'C' | 'F' | 'waterOz';
const LIMITS: Record<NumKey, [number, number]> = { kcal: [RULES.kcalFloor, 6000], P: [40, 300], C: [50, 800], F: [20, 200], waterOz: [32, 250] };
const toStr = (n: number | undefined) => (n == null ? '' : String(n));

export const PAGE_TITLE: Record<MePage, string> = {
  goals: 'My goals', targets: 'Nutrition targets', practice: 'Practice and hydration', food: 'Food preferences',
  reminders: 'Reminders', ai: 'AI meal ideas', team: 'Team and privacy', look: 'Appearance', reset: 'Start over',
};

export function ProfileView({ page, profile, onSave, onBack, theme, onTheme, onStartOver, shareStatus, focus, streakOn, onStreak, munch }: {
  page: MePage; profile: Profile; onSave: (p: Profile, quiet?: boolean) => void; onBack: () => void; theme: Theme; onTheme: (t: Theme) => void; onStartOver: () => void;
  shareStatus: { at?: string; err?: string }; focus?: string;   // a section to scroll to (its heading's id)
  streakOn: boolean; onStreak: (on: boolean) => void; munch?: ReactNode;
}) {
  useEffect(() => {
    const el = focus ? document.getElementById(focus) : null;
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 });
  }, [focus]);
  const [p, setP] = useState<Profile>(profile);
  const [w, setW] = useState<WeightDraft>(weightDraft(profile));
  const [nums, setNums] = useState<Record<NumKey, string>>({
    kcal: toStr(profile.custom.kcal), P: toStr(profile.custom.P), C: toStr(profile.custom.C), F: toStr(profile.custom.F), waterOz: toStr(profile.custom.waterOz),
  });
  const [split, setSplit] = useState(profile.carbSplit);

  const numErr = (k: NumKey) => {
    const s = nums[k].trim();
    if (!s) return '';
    const n = Number(s), [lo, hi] = LIMITS[k];
    return Number.isFinite(n) && n >= lo && n <= hi ? '' : `Use ${lo}–${hi}, or leave it empty for auto.`;
  };
  const wErr = weightErrors(w);
  const errors = [...wErr, ...(['kcal', 'P', 'C', 'F', 'waterOz'] as NumKey[]).map(numErr).filter(Boolean),
    ...(p.share.on && !p.share.name.trim() ? ['Add your name for your coach, or stop sharing.'] : [])];

  const draft = useMemo((): Profile => {
    const custom: Profile['custom'] = {};
    (Object.keys(nums) as NumKey[]).forEach(k => { const s = nums[k].trim(); if (s && !numErr(k)) custom[k] = Math.round(Number(s)); });
    const ok = !wErr.length;
    return { ...p, custom, carbSplit: split, reminders: cleanReminders(p.reminders), share: { ...p.share, name: p.share.name.trim() },
      weight: ok ? +w.weight : profile.weight, goalWeight: ok ? +w.goalWeight : profile.goalWeight, goalDate: ok ? w.goalDate : profile.goalDate };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, w, nums, split]);
  const t = computeTargets(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);

  const setNum = (k: NumKey) => (e: ChangeEvent<HTMLInputElement>) => setNums({ ...nums, [k]: e.target.value });
  // two taps instead of confirm(): works in every browser and app frame
  const [leaveArmed, setLeaveArmed] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  // every valid change saves itself a moment after you stop typing: no button to find, nothing lost when you go back
  const [savedAt, setSavedAt] = useState(0);
  useEffect(() => {
    if (!dirty || errors.length) return;
    const id = setTimeout(() => { onSave(draft, true); setSavedAt(Date.now()); }, 500);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(draft), errors.length]);
  const back = () => {
    if (dirty && !errors.length) { onSave(draft, true); onBack(); return; }
    if (!dirty || leaveArmed) onBack(); else setLeaveArmed(true);
  };
  const save = () => { if (!errors.length) { if (dirty) onSave(draft); onBack(); } };
  // A Wrestler's Guide to Making Weight: protein 0.7–1 g and fat 0.3–0.5 g per lb of body weight
  const rangeHint = (k: NumKey) => {
    const r = k === 'P' ? MACRO_RANGES.protein : k === 'F' ? MACRO_RANGES.fat : null;
    const n = Number(nums[k].trim()), lb = draft.weight;
    if (!r || !nums[k].trim() || !(lb > 0)) return '';
    const lo = Math.round(r[0] * lb), hi = Math.round(r[1] * lb);
    return n < lo || n > hi ? `The usual range for a wrestler your weight is ${lo}–${hi} g (${r[0]}–${r[1]} g per lb).` : '';
  };
  const numField = (k: NumKey, label: string, unit: string, auto: number) => (
    <div className="field">
      <label htmlFor={`n-${k}`}>{label}</label>
      <div className="unit"><input id={`n-${k}`} type="number" inputMode="numeric" placeholder={`${auto} (auto)`} value={nums[k]} onChange={setNum(k)} /><em>{unit}</em></div>
      {numErr(k) && <span className="hint" style={{ color: 'var(--warn)' }}>{numErr(k)}</span>}
      {!numErr(k) && rangeHint(k) && <span className="hint">{rangeHint(k)}</span>}
    </div>
  );

  const show = (x: MePage) => page === x;
  const settings = page !== 'look' && page !== 'reset' && (page !== 'team' || shareAvailable());
  return (
    <main className="app no-bar">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to Me" onClick={back}><Left /></button>
        <h1>{PAGE_TITLE[page]}</h1>
      </div>
      {leaveArmed && dirty && <p className="notice warn" role="alert">{errors[0] ?? 'Something isn’t filled in right.'} Fix it to save, or tap back again to leave without that change.</p>}
      {settings && <p className="fine autosave" aria-live="polite">{errors.length && dirty ? <span style={{ color: 'var(--warn)' }}>Not saved yet: {errors[0]}</span> : savedAt ? 'Saved. Your plan is updated.' : 'Changes save as you go.'}</p>}

      {show('goals') && <>
        <section className="psec" aria-labelledby="ps-weight">
          <h2 className="h" id="ps-weight">Weight and goal</h2>
          <WeightFields value={w} onChange={setW} base={p} />
          <p className="fine">Log your weigh-ins in <a href="#me/weight">Weight</a>; your newest one becomes your weight now.</p>
        </section>
        <section className="psec" aria-labelledby="ps-goals">
          <h2 className="h" id="ps-goals">What you’re working on</h2>
          <GoalPicker value={p.goals} onChange={goals => setP({ ...p, goals })} note={p.goalNote} onNote={goalNote => setP({ ...p, goalNote })} />
        </section>
      </>}

      {show('targets') && <>
        <section className="psec" aria-labelledby="ps-targets">
          <h2 className="h" id="ps-targets">Daily targets</h2>
          <p className="fine">Worked out from your weight: about {fmt(t.maintenance)} calories to hold steady ({RULES.maintenancePerLb} per lb, a rough estimate for an in-season wrestler), protein at 1 g and fat at about 0.3 g per lb of body weight, and carbs fill the rest of your calories. Change the calories and only the carbs move. Leave a box empty to use the auto number; fill it in if your coach or a dietitian gave you yours.</p>
          <div className="grid2">
            {numField('kcal', 'Calories', 'kcal', t.auto.kcal)}
            {numField('P', 'Protein', 'g', t.auto.P)}
            {numField('C', 'Carbs', 'g', t.auto.C)}
            {numField('F', 'Fat', 'g', t.auto.F)}
          </div>
          <p className="mathline tnum">{t.P}×4 + {t.C}×4 + {t.F}×9 = <b>{fmt(t.kcal)} kcal</b>{t.filled === 'C' ? ' (carbs set to fit your calories)' : t.filled === 'F' ? ' (fat set to fit your calories)' : ''}</p>
          <p className="fine">The plan never goes under {fmt(t.floor)} calories for you.</p>
        </section>
        <section className="psec" aria-labelledby="ps-lean">
          <h2 className="h" id="ps-lean">Leniency</h2>
          <LeniencyField value={p.leniency} onChange={leniency => setP({ ...p, leniency })} t={t} />
        </section>
      </>}

      {show('practice') && (
        <section className="psec" aria-labelledby="ps-water">
          <h2 className="h" id="ps-water">Water and carb timing</h2>
          {numField('waterOz', 'Water baseline (rest day)', 'oz', t.auto.waterOz)}
          <div className="field">
            <label htmlFor="split">Carbs before practice: <b className="tnum">{split}% / {100 - split}% after</b></label>
            <input id="split" type="range" min={RANGES.carbsBefore.low} max={RANGES.carbsBefore.high} step={5} value={clampSplit(split)} onChange={e => setSplit(Number(e.target.value))} />
            <span className="hint">Anywhere from 60:40 to 70:30 counts as on target; this sets where your meals aim. It assumes practice is in the afternoon or evening.</span>
          </div>
          <div className="field">
            <span className="lbl" id="salt-l">Lower salt before weigh-in <span className="hint">(optional)</span></span>
            <div className="seg" role="group" aria-labelledby="salt-l">
              {[0, ...SALT_CUT.choices].map(n => (
                <button key={n} type="button" aria-pressed={(p.saltCut ?? 0) === n} onClick={() => setP({ ...p, saltCut: n })}>{n ? `${n}% less` : 'Off'}</button>
              ))}
            </div>
            <span className="hint">From A Wrestler’s Guide to Making Weight: optionally eat 25–75% less salt 2 days and 1 day before weigh-in (and before an after-school weigh-in), against a normal day of about {SALT_CUT.normalMg.toLocaleString('en-US')} mg. It drops a little water weight but can cost some performance, so less is better. Your water never goes down, and salt goes right back in after weigh-in. Check with your coach or a parent first.</span>
          </div>
          <p className="fine">Practice times and weigh-ins live in <a href="#schedule">Schedule</a>.</p>
        </section>
      )}

      {show('food') && (
        <section className="psec" aria-labelledby="ps-food">
          <h2 className="h" id="ps-food">Food</h2>
          <FavoritePicker value={p.favorites} onChange={favorites => setP({ ...p, favorites })} />
          <AvoidField value={p.avoid} onChange={avoid => setP({ ...p, avoid })} />
          <span className="lbl">Sweet or savory?</span>
          <TasteSeg value={p.taste} onChange={taste => setP({ ...p, taste })} />
          <p className="fine">The foods you have at home go in <a href="#meals/pantry">Pantry</a>.</p>
        </section>
      )}

      {show('reminders') && (
        <section className="psec" aria-labelledby="ps-remind">
          <h2 className="h" id="ps-remind">Reminders when you open the app</h2>
          <p className="fine">You’ll always see the team’s two:</p>
          <ol className="greet-list small">{TEAM_REMINDERS.map(r => <li key={r}>{r}</li>)}</ol>
          <ReminderEditor value={p.reminders} onChange={reminders => setP({ ...p, reminders })} />
        </section>
      )}

      {show('ai') && (
        <section className="psec" aria-label="AI meal ideas" id="ps-ai">
          <AiBox value={p.ai} onChange={ai => setP({ ...p, ai })} />
        </section>
      )}

      {show('team') && <>
        {shareAvailable() && (
          <section className="psec" aria-labelledby="ps-share" id="ps-share-sec">
            <ShareBox value={p.share} onChange={share => setP({ ...p, share })} teamCode={p.ai.code} saved={profile.share} status={shareStatus} />
          </section>
        )}
        {munch}
        <section className="psec" aria-labelledby="me-coach">
          <h2 className="h" id="me-coach">For coaches</h2>
          <p className="fine">The coach portal shows the logs wrestlers chose to share. It needs the coach code; without it, it shows nothing.</p>
          <a className="btn ghost" href="#coach">Open the coach portal</a>
        </section>
        <p className="fine">Your plan, meals and weights stay on this phone. Nothing goes to your coach unless you turn on sharing, and your pantry never does.</p>
      </>}

      {show('look') && <>
        <section className="psec" aria-labelledby="ps-look">
          <h2 className="h" id="ps-look">Light or dark</h2>
          <div className="seg" role="group" aria-labelledby="ps-look">
            {(['auto', 'light', 'dark'] as Theme[]).map(x => (
              <button key={x} type="button" aria-pressed={theme === x} onClick={() => onTheme(x)}>{x === 'auto' ? 'Auto' : x === 'light' ? 'Light' : 'Dark'}</button>
            ))}
          </div>
        </section>
        <section className="psec" aria-labelledby="me-streak">
          <h2 className="h" id="me-streak">Streak</h2>
          <label className="check-row">
            <input type="checkbox" checked={streakOn} onChange={e => onStreak(e.target.checked)} />
            <span>Show my streak <span className="hint">(days in a row you ate at least half your meals)</span></span>
          </label>
        </section>
      </>}

      {show('reset') && (
        <section className="psec" aria-labelledby="ps-reset">
          <h2 className="h" id="ps-reset">Clear everything on this phone</h2>
          <p className="fine">Clears your answers, picks, foods, weigh-ins and water on this phone and asks the questions again. If you share with your coach, your log is deleted from the team server too.</p>
          <button type="button" className="btn danger" onClick={() => { if (resetArmed) onStartOver(); else setResetArmed(true); }}>{resetArmed ? 'Tap again to clear everything' : 'Start over'}</button>
          {resetArmed && <button type="button" className="linkbtn" onClick={() => setResetArmed(false)}>Keep my plan</button>}
        </section>
      )}

      {settings && (
        <div className="ob-actions solo">
          {errors.length > 0 && dirty && <p className="err" role="alert">{errors[0]}</p>}
          <button type="button" className="btn primary wide" onClick={save} disabled={dirty && errors.length > 0}>Done</button>
        </div>
      )}
    </main>
  );
}
