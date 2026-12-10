// Me: your numbers and a hub of short pages: weight, goals, targets, practice, food, reminders, AI, team and privacy, appearance.
import type { Profile } from '../types';
import type { Targets } from '../lib/profile';
import { GOALS, prettyDate } from '../lib/profile';
import { fmt } from '../lib/calc';
import { niceDate } from '../lib/schedule';
import { shareAvailable } from '../lib/share';
import { aiAvailable } from '../lib/ai';
import { one } from '../lib/weights';
import { go } from '../lib/route';
import { WeightCard } from './WeightLog';
import { Left, Right, Scale } from './Icons';

function Row({ href, title, sub, extra }: { href: string; title: string; sub: string; extra?: string }) {
  return (
    <li>
      <a href={href}>
        <span className="me-t"><b>{title}</b><small>{sub}</small></span>
        {extra && <span className="me-x">{extra}</span>}
        <Right width={18} height={18} />
      </a>
    </li>
  );
}

export function MeMain({ profile, t, lastWeight }: { profile: Profile; t: Targets; lastWeight?: string }) {
  const n = profile.goals.filter(g => GOALS.some(x => x.id === g)).length;
  const goals = n ? `${n} goal${n > 1 ? 's' : ''} picked` : '';
  return (
    <main className="app tabbed">
      <div className="tab-head"><h1>Me</h1></div>
      <section className="card me-sum" aria-label="Your numbers">
        <p className="me-w"><b className="tnum">{profile.weight} lb</b><span> now · goal {profile.goalWeight} lb{profile.goalDate ? ` by ${prettyDate(profile.goalDate)}` : ''}</span></p>
        <div className="chips">
          <span className="chip fill tnum">{fmt(t.kcal)} cal a day</span>
          <span className="chip tnum">{t.P}P · {t.C}C · {t.F}F</span>
          <span className="chip tnum">{t.waterOz} oz water</span>
        </div>
        <a className="linkbtn" href="#me/targets">How these are worked out</a>
      </section>

      <h2 className="h me-group">You</h2>
      <ul className="melist">
        <li>
          <a href="#me/weight" className="me-weight">
            <Scale width={24} height={24} />
            <span className="me-t"><b>Weight</b><small>{lastWeight ?? 'Log a weigh-in and see your trend'}</small></span>
            <Right width={18} height={18} />
          </a>
        </li>
        <Row href="#me/goals" title="My goals" sub="Goal weight, the date, and what you’re working on" extra={goals} />
      </ul>

      <h2 className="h me-group">Your plan</h2>
      <ul className="melist">
        <Row href="#me/targets" title="Nutrition targets" sub="Calories, protein, carbs, fat and a flex day" extra={Object.keys(profile.custom).some(k => k !== 'waterOz') ? 'Custom' : 'Auto'} />
        <Row href="#me/practice" title="Practice and hydration" sub="Water, carbs before practice, optional salt" extra={`${profile.carbSplit}:${100 - profile.carbSplit}`} />
        <Row href="#me/food" title="Food preferences" sub="Favorites, foods to avoid, sweet or savory" />
        <Row href="#me/reminders" title="Reminders" sub="Shown when you open the app" />
        {aiAvailable() && <Row href="#me/ai" title="AI meal ideas" sub="Gemini builds meals around your favorites" extra={profile.ai.on ? 'On' : 'Off'} />}
      </ul>

      <h2 className="h me-group">App</h2>
      <ul className="melist">
        <Row href="#me/team" title="Team and privacy" sub="Share with your coach, Munchmark, coach portal" extra={shareAvailable() ? (profile.share.on ? 'Sharing' : 'Private') : ''} />
        <Row href="#me/look" title="Appearance" sub="Light or dark, streak" />
      </ul>

      <p className="fine">Your plan, meals and weights stay on this phone. Nothing goes to your coach unless you turn on sharing.</p>
      <a className="linkbtn" href="#me/reset">Start over</a>
    </main>
  );
}

export function WeightPage({ today, weights, goal, onSave }: { today: string; weights: Record<string, number>; goal: number; onSave: (date: string, lb: number | null) => void }) {
  const list = Object.entries(weights).sort(([a], [b]) => b.localeCompare(a));
  return (
    <main className="app tabbed">
      <div className="pnav top">
        <button type="button" className="iconbtn" aria-label="Back to Me" onClick={() => go('#me')}><Left /></button>
        <h1>Weight</h1>
      </div>
      <WeightCard date={today} today={today} weights={weights} goal={goal} onSave={lb => onSave(today, lb)} />
      <section className="sec" aria-labelledby="wh-h">
        <h2 className="h" id="wh-h">History</h2>
        {list.length === 0 ? <p className="fine">No weigh-ins yet.</p> : (
          <ul className="whist">
            {list.map(([d, lb], i) => {
              const prev = list[i + 1]?.[1];
              const ch = prev != null ? Math.round((lb - prev) * 10) / 10 : null;
              return (
                <li key={d}>
                  <span>{d === today ? 'Today' : niceDate(d)}</span>
                  <b className="tnum">{one(lb)} lb</b>
                  <span className={`tnum wh-ch${ch != null && ch < 0 ? ' down' : ''}`}>{ch == null ? '' : ch === 0 ? 'same' : `${ch > 0 ? '+' : '−'}${one(Math.abs(ch))}`}</span>
                  <button type="button" className="xbtn" aria-label={`Remove the weigh-in on ${niceDate(d)}`} onClick={() => onSave(d, null)}>×</button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="fine">Kept for 6 months on this phone. Your newest weigh-in is your “weight now”, and the plan follows it.</p>
      </section>
    </main>
  );
}
