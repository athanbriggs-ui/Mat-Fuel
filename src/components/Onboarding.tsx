// First run: the four questions, in order, then the plan they add up to.
import { useState } from 'react';
import type { Profile, Taste } from '../types';
import { computeTargets, emptyProfile } from '../lib/profile';
import { fmt } from '../lib/calc';
import { AiBox, AvoidField, FavoritePicker, GoalPicker, TastePicker, WeightFields, weightDraft, weightErrors, type WeightDraft } from './Pickers';
import { TopBar } from './PlanParts';

const QUESTIONS = [
  { q: 'What are your favorite foods?', sub: 'Tap a few or type your own. Your meals get built around them.' },
  { q: 'Sweet or savory?', sub: 'What do you reach for when you’re hungry?' },
  { q: 'What are your goals?', sub: 'Pick what matters this season. The note at the end is optional.' },
  { q: 'What do you weigh now, what do you want to weigh, and by when?', sub: 'Your calories and macros come from this. You can change it any time.' },
];

export function Onboarding({ onDone }: { onDone: (p: Profile) => void }) {
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile>(emptyProfile);
  const [taste, setTaste] = useState<Taste | null>(null);
  const [w, setW] = useState<WeightDraft>(weightDraft(p));

  const withWeights = (): Profile => ({ ...p, taste: taste ?? 'both', weight: +w.weight, goalWeight: +w.goalWeight, goalDate: w.goalDate });
  const canNext = [p.favorites.length > 0, taste !== null, p.goals.length > 0, weightErrors(w).length === 0, true][step];
  const next = () => {
    if (!canNext) return;
    if (step < 4) { setStep(step + 1); window.scrollTo(0, 0); }
    else onDone(withWeights());
  };
  const back = () => { setStep(Math.max(0, step - 1)); window.scrollTo(0, 0); };

  const t = step === 4 ? computeTargets(withWeights()) : null;
  return (
    <main className="ob">
      <div className="ob-top">
        <TopBar />
        <span className="steps" aria-label={`Question ${Math.min(step + 1, 4)} of 4`}>
          {[0, 1, 2, 3].map(i => <i key={i} className={i < step ? 'done' : i === step ? 'on' : ''} />)}
        </span>
      </div>

      {step < 4 ? (
        <div className="ob-q">
          <small>{step + 1} of 4</small>
          <h1>{QUESTIONS[step].q}</h1>
          <p>{QUESTIONS[step].sub}</p>
        </div>
      ) : (
        <div className="ob-q">
          <small>All set</small>
          <h1>Here’s your plan</h1>
          <p>Built from your weight and goal. Change any of it later in Profile (top right).</p>
        </div>
      )}

      <div className="ob-body">
        {step === 0 && <>
          <FavoritePicker value={p.favorites} onChange={favorites => setP({ ...p, favorites })} />
          <AvoidField value={p.avoid} onChange={avoid => setP({ ...p, avoid })} />
        </>}
        {step === 1 && <TastePicker value={taste} onChange={setTaste} />}
        {step === 2 && <GoalPicker value={p.goals} onChange={goals => setP({ ...p, goals })} note={p.goalNote} onNote={goalNote => setP({ ...p, goalNote })} />}
        {step === 3 && <WeightFields value={w} onChange={setW} base={p} />}
        {step === 4 && t && <>
          <div className="kv tnum">
            <div><span>Calories a day</span><b>{fmt(t.kcal)}</b></div>
            <div><span>Protein</span><b>{t.P} g</b></div>
            <div><span>Carbs</span><b>{t.C} g</b></div>
            <div><span>Fat</span><b>{t.F} g</b></div>
            <div><span>Water baseline</span><b>{t.waterOz} oz</b></div>
            <div><span>Carbs before / after practice</span><b>{t.split}/{100 - t.split}</b></div>
          </div>
          <p className="notice">No dehydrating, no skipping meals, no saunas. Weight comes off from food, and the last few days before weigh-in swap to low-fiber foods.</p>
          <AiBox value={p.ai} onChange={ai => setP({ ...p, ai })} />
        </>}
      </div>

      <div className={`ob-actions${step === 0 ? ' solo' : ''}`}>
        {step > 0 && <button type="button" className="btn ghost" onClick={back}>Back</button>}
        <button type="button" className="btn primary" onClick={next} disabled={!canNext}>{step === 4 ? 'Start my plan' : 'Next'}</button>
      </div>
    </main>
  );
}
