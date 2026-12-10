// Answer pickers shared by onboarding and Profile.
import { useEffect, useState, type ChangeEvent } from 'react';
import type { Profile, Taste } from '../types';
import { FAVORITE_CHOICES, splitFavorites } from '../lib/prefs';
import { GOALS, addDays, computeTargets, isoDate, parseDate, prettyDate } from '../lib/profile';
import { RULES } from '../config';
import { AiError, aiAvailable, checkCode, serverNeedsCode } from '../lib/ai';
import { eventTitle, niceDate, upcomingWeighIns } from '../lib/schedule';
import { Check, Sparkle } from './Icons';

/** Favorites are typed: dishes, snacks, restaurants, anything. Gemini reads them as written. */
export function FavoritePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const has = (f: string) => value.some(v => v.toLowerCase() === f.toLowerCase());
  const toggle = (f: string) => onChange(has(f) ? value.filter(v => v.toLowerCase() !== f.toLowerCase()) : [...value, f].slice(0, 20));
  const add = () => {
    const fresh = splitFavorites(text).filter(f => !has(f));
    if (fresh.length) onChange([...value, ...fresh].slice(0, 20));
    setText('');
  };
  const own = value.filter(v => !FAVORITE_CHOICES.some(c => c.toLowerCase() === v.toLowerCase()));
  return (
    <div className="sec fav-pick">
      <span className="lbl" id="fav-l">Tap the ones you like</span>
      <div className="chips" role="group" aria-labelledby="fav-l">
        {FAVORITE_CHOICES.map(c => <button key={c} type="button" className="chip" aria-pressed={has(c)} onClick={() => toggle(c)}>{c}</button>)}
        {own.map(c => <button key={c} type="button" className="chip" aria-pressed onClick={() => toggle(c)} aria-label={`Remove ${c}`}>{c} ×</button>)}
      </div>
      <div className="field">
        <label htmlFor="favs">Type your own <span className="hint">(dishes, snacks, restaurants)</span></label>
        <div className="row-add">
          <input id="favs" type="text" value={text} maxLength={200} enterKeyHint="done"
            placeholder="e.g. chicken alfredo, Chick-fil-A nuggets"
            onChange={e => setText(e.target.value)} onBlur={() => { if (text.trim()) add(); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" className="btn ghost" onClick={add} disabled={!text.trim()}>Add</button>
        </div>
        <span className="hint">{value.length ? `${value.length} picked${value.length >= 20 ? ' (the most it keeps)' : ''}.` : 'Pick at least one.'} Separate several with commas.</span>
      </div>
    </div>
  );
}

export function AvoidField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="avoid">Anything you can't eat? <span className="hint">(allergies or foods you won't eat, optional)</span></label>
      <input id="avoid" type="text" value={value} maxLength={200} placeholder="e.g. peanuts, shellfish, mushrooms" onChange={e => onChange(e.target.value)} />
    </div>
  );
}

const TASTES: { id: Taste; label: string; sub: string; emoji: string; c: string }[] = [
  { id: 'sweet', label: 'Sweet', sub: 'Fruit, honey, yogurt bowls, shakes', emoji: '🍯', c: 'var(--yellow)' },
  { id: 'savory', label: 'Savory', sub: 'Eggs, meat, rice bowls, sandwiches', emoji: '🧂', c: 'var(--orange)' },
  { id: 'both', label: 'Both', sub: 'Mix it up', emoji: '🤝', c: 'var(--green)' },
];
export function TastePicker({ value, onChange }: { value: Taste | null; onChange: (v: Taste) => void }) {
  return (
    <div className="tastes" role="group" aria-label="Sweet or savory">
      {TASTES.map(t => (
        <button key={t.id} type="button" className="taste" aria-pressed={value === t.id} onClick={() => onChange(t.id)}>
          <span className="blob" style={{ ['--c' as string]: t.c }} aria-hidden="true">{t.emoji}</span>
          <span><b>{t.label}</b><span>{t.sub}</span></span>
        </button>
      ))}
    </div>
  );
}
export function TasteSeg({ value, onChange }: { value: Taste; onChange: (v: Taste) => void }) {
  return (
    <div className="seg" role="group" aria-label="Sweet or savory">
      {TASTES.map(t => <button key={t.id} type="button" aria-pressed={value === t.id} onClick={() => onChange(t.id)}>{t.label}</button>)}
    </div>
  );
}

export function GoalPicker({ value, onChange, note, onNote }: { value: string[]; onChange: (v: string[]) => void; note: string; onNote: (v: string) => void }) {
  const toggle = (id: string) => {
    let next = value.includes(id) ? value.filter(v => v !== id) : [...value, id];
    // losing, holding and gaining can't all be the goal at once
    const weightGoals = ['make-weight', 'maintain', 'gain'];
    if (weightGoals.includes(id) && next.includes(id)) next = next.filter(v => v === id || !weightGoals.includes(v));
    onChange(next);
  };
  return (
    <div className="sec">
      <div className="goals" role="group" aria-label="Goals">
        {GOALS.map(g => (
          <button key={g.id} type="button" className="goal" aria-pressed={value.includes(g.id)} onClick={() => toggle(g.id)}>
            <span className="box"><Check /></span>
            <span><b>{g.label}</b><span>{g.sub}</span></span>
          </button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="goal-note">Anything else? <span className="hint">(optional)</span></label>
        <input id="goal-note" type="text" value={note} maxLength={200} placeholder="e.g. wrestling at 126 for districts" onChange={e => onNote(e.target.value)} />
      </div>
    </div>
  );
}

export interface WeightDraft { weight: string; goalWeight: string; goalDate: string }
export const weightDraft = (p: Pick<Profile, 'weight' | 'goalWeight' | 'goalDate'>): WeightDraft =>
  ({ weight: p.weight ? String(p.weight) : '', goalWeight: p.goalWeight ? String(p.goalWeight) : '', goalDate: p.goalDate });

const lbOk = (s: string) => { const n = Number(s); return s.trim() !== '' && Number.isFinite(n) && n >= 70 && n <= 350; };
export function weightErrors(d: WeightDraft, today = new Date()): string[] {
  const e: string[] = [];
  if (!lbOk(d.weight)) e.push('Enter your weight now (70–350 lb).');
  if (!lbOk(d.goalWeight)) e.push('Enter the weight you want to be (70–350 lb).');
  const g = parseDate(d.goalDate);
  if (!g) e.push('Pick the weigh-in (or date) you want to be there by.');
  else if (g <= today) e.push('Pick a date after today.');
  return e;
}

export function WeightFields({ value, onChange, base }: { value: WeightDraft; onChange: (v: WeightDraft) => void; base: Profile }) {
  const set = (k: keyof WeightDraft) => (e: ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  const min = isoDate(addDays(new Date(), 1));
  const weighIns = upcomingWeighIns(isoDate(new Date()));
  const [other, setOther] = useState(() => !!value.goalDate && !weighIns.some(w => w.date === value.goalDate));
  return (
    <div className="sec">
      <div className="grid2">
        <div className="field">
          <label htmlFor="w-now">Weight now</label>
          <div className="unit"><input id="w-now" type="number" inputMode="decimal" min={70} max={350} step={0.1} placeholder="128" value={value.weight} onChange={set('weight')} /><em>lb</em></div>
        </div>
        <div className="field">
          <label htmlFor="w-goal">Goal weight</label>
          <div className="unit"><input id="w-goal" type="number" inputMode="decimal" min={70} max={350} step={0.1} placeholder="123" value={value.goalWeight} onChange={set('goalWeight')} /><em>lb</em></div>
        </div>
      </div>
      <div className="field">
        <label htmlFor="w-when">By which weigh-in?</label>
        <select id="w-when" value={other ? 'other' : value.goalDate} onChange={e => {
          if (e.target.value === 'other') { setOther(true); return; }
          setOther(false); onChange({ ...value, goalDate: e.target.value });
        }}>
          <option value="" disabled>Pick a weigh-in…</option>
          {weighIns.map(w => <option key={w.date} value={w.date}>{niceDate(w.date)} · {eventTitle(w.event)}{w.event.note ? ` (${w.event.note.toLowerCase()})` : ''}</option>)}
          <option value="other">Another date…</option>
        </select>
        {other && <input id="w-date" type="date" aria-label="Goal date" min={min} value={value.goalDate} onChange={set('goalDate')} />}
      </div>
      <PaceNote draft={value} base={base} />
    </div>
  );
}

/** Live feedback on the goal: how fast it is, and what the plan will actually do. Never plans a crash cut. */
export function PaceNote({ draft, base }: { draft: WeightDraft; base: Profile }) {
  if (weightErrors(draft).length) return null;
  const p = { ...base, weight: +draft.weight, goalWeight: +draft.goalWeight, goalDate: draft.goalDate };
  const t = computeTargets(p);
  const pc = t.pace;
  const lb = (n: number) => `${+n.toFixed(1)} lb`;
  const weeks = Math.max(1, Math.round(pc.days / 7));
  const when = `${weeks} week${weeks === 1 ? '' : 's'}`;
  if (pc.direction === 'maintain') {
    return <div className="pace notice good"><b>Hold steady</b><span>You're at your goal, so the plan keeps you there: about {t.kcal.toLocaleString()} calories a day.</span></div>;
  }
  if (pc.direction === 'gain') {
    return (
      <div className={`pace notice ${pc.level === 'tooFast' ? 'warn' : 'good'}`}>
        <b>+{lb(Math.abs(pc.diff))} in {when}</b>
        <span>About {lb(pc.lbPerWeek)} a week. {pc.level === 'tooFast'
          ? `Gaining faster than about 1 lb a week is mostly fat, so the plan adds up to ${RULES.maxSurplus} calories a day${t.pace.planDate ? ` and gets you there around ${prettyDate(t.pace.planDate)}` : ''}.`
          : 'A steady pace that adds muscle, not just weight.'}</span>
      </div>
    );
  }
  const pctTxt = `${pc.pctPerWeek.toFixed(1)}% of your body weight`;
  if (pc.level === 'tooFast') {
    return (
      <div className="pace notice bad">
        <b>−{lb(pc.diff)} in {when} is too fast</b>
        <span>That's {lb(pc.lbPerWeek)} a week ({pctTxt}), more than the {RULES.safeLossPct}%-a-week limit school weight plans allow. Losing it that fast would take dehydrating or starving, and this plan never does that.
          {t.pace.planDate ? ` Eating to this plan, you'd get there around ${prettyDate(t.pace.planDate)}.` : ''} If there isn’t enough time, go up a weight class; talk to your coach about the right one.</span>
      </div>
    );
  }
  return (
    <div className={`pace notice ${pc.level === 'fast' ? 'warn' : 'good'}`}>
      <b>−{lb(pc.diff)} in {when}</b>
      <span>About {lb(pc.lbPerWeek)} a week ({pctTxt}). {pc.level === 'fast'
        ? `That's on the fast side. The plan loses about ${lb(t.pace.planLbPerWeek)} a week from food${t.pace.planDate ? `, so around ${prettyDate(t.pace.planDate)}` : ''}; the low-fiber days before weigh-in usually take off another 2–3 lb.`
        : 'A steady, realistic pace.'}</span>
    </div>
  );
}

/** Gemini on or off, the team code, and the 18+ confirmation Google's terms require. */
export function AiBox({ value, onChange }: { value: Profile['ai']; onChange: (v: Profile['ai']) => void }) {
  const [state, setState] = useState<'idle' | 'checking' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  useEffect(() => { let on = true; void serverNeedsCode().then(n => on && setNeedsCode(n)); return () => { on = false; }; }, []);
  if (!aiAvailable()) return null;
  const turnOn = async () => {
    setState('checking'); setErr('');
    try { await checkCode(value.code); onChange({ ...value, on: true }); setState('idle'); }
    catch (e) { setState('error'); const x = e as AiError; setErr(`${x.message}${x.detail ? ` Google said: ${x.detail}` : ''}`); }
  };
  const [test, setTest] = useState('');
  const runTest = async () => {
    setTest('Asking Gemini…');
    try { await checkCode(value.code); setTest('Gemini answered. AI ideas are working.'); }
    catch (e) { const x = e as AiError; setTest(`${x.message}${x.detail ? ` Google said: ${x.detail}` : ''}`); }
  };
  return (
    <div className="ai-box">
      <h2><Sparkle width={20} height={20} /> AI meal ideas</h2>
      <p className="fine">Fresh meal ideas built around your favorite foods, from Google Gemini through your team's server. What's sent: your food answers, goals, weights, any meal you ask it to count, and your pantry list if you keep one. Your name isn't asked for. Google's terms say you must be 18 or older to use it. Without it you get the built-in meals.</p>
      {value.on ? (
        <>
          <p className="notice good">AI ideas are on. Tap <b>New options</b> on any meal.</p>
          <button type="button" className="btn ghost" onClick={runTest}>Test Gemini</button>
          {test && <p className="fine" role="status">{test}</p>}
          <button type="button" className="btn ghost" onClick={() => onChange({ ...value, on: false })}>Turn off AI ideas</button>
        </>
      ) : (
        <>
          <label className="check-row"><input type="checkbox" checked={value.adult} onChange={e => onChange({ ...value, adult: e.target.checked })} /> I'm 18 or older</label>
          {needsCode && (
            <div className="field">
              <label htmlFor="team-code">Team code <span className="hint">(from whoever set up the app)</span></label>
              <input id="team-code" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} value={value.code} maxLength={60}
                onChange={e => onChange({ ...value, code: e.target.value })} />
            </div>
          )}
          <button type="button" className="btn primary" disabled={!value.adult || state === 'checking'} onClick={turnOn}>
            {state === 'checking' ? <><span className="spin" /> Checking…</> : 'Turn on AI ideas'}
          </button>
          {state === 'error' && <p className="err" role="alert">{err}</p>}
        </>
      )}
    </div>
  );
}
