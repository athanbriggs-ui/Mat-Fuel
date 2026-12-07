// Me: your numbers, your weight (its own page), every setting, and the coach portal (it shows nothing without the coach code).
import type { ReactNode } from 'react';
import type { Profile } from '../types';
import type { Theme } from '../state';
import type { Targets } from '../lib/profile';
import { prettyDate } from '../lib/profile';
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

export function MeMain({ profile, t, theme, onTheme, streakOn, onStreak, lastWeight, munch }: {
  profile: Profile; t: Targets; theme: Theme; onTheme: (t: Theme) => void; streakOn: boolean; onStreak: (on: boolean) => void; lastWeight?: string;
  munch?: ReactNode;   // the Munchmark link section, when the team server is set up
}) {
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
        <a className="linkbtn" href="#me/plan/ps-targets">How these are worked out</a>
      </section>

      <ul className="melist">
        <li>
          <a href="#me/weight" className="me-weight">
            <Scale width={24} height={24} />
            <span className="me-t"><b>Weight</b><small>{lastWeight ?? 'Log a weigh-in and see your trend'}</small></span>
            <Right width={18} height={18} />
          </a>
        </li>
        <Row href="#me/plan/ps-weight" title="Weight goal" sub="Your goal weight and when you want to be there" />
        <Row href="#me/plan/ps-targets" title="Daily targets" sub="Calories, protein, carbs and fat; auto or your own" />
        <Row href="#me/plan/ps-lean" title="Leniency" sub="A flex day each week" extra={profile.leniency.level ? 'On' : 'Off'} />
        <Row href="#me/plan/ps-water" title="Water and carb timing" sub="Your water baseline and carbs before practice" />
        <Row href="#me/plan/ps-food" title="Food" sub="Favorites, foods to avoid, sweet or savory, goals" />
        <Row href="#me/plan/ps-remind" title="Reminders" sub="Shown when you open the app" />
        {aiAvailable() && <Row href="#me/plan/ps-ai" title="AI meal ideas" sub="Gemini builds meals around your favorites" extra={profile.ai.on ? 'On' : 'Off'} />}
        {shareAvailable() && <Row href="#me/plan/ps-share" title="Share with my coach" sub="Send your log to your coach" extra={profile.share.on ? 'On' : 'Off'} />}
      </ul>

      {munch}

      <section className="psec" aria-labelledby="me-streak">
        <h2 className="h" id="me-streak">Streak</h2>
        <label className="check-row">
          <input type="checkbox" checked={streakOn} onChange={e => onStreak(e.target.checked)} />
          <span>Show my streak <span className="hint">(days in a row you ate at least half your meals)</span></span>
        </label>
      </section>

      <section className="psec" aria-labelledby="me-look">
        <h2 className="h" id="me-look">Light or dark</h2>
        <div className="seg" role="group" aria-labelledby="me-look">
          {(['auto', 'light', 'dark'] as Theme[]).map(x => (
            <button key={x} type="button" aria-pressed={theme === x} onClick={() => onTheme(x)}>{x === 'auto' ? 'Auto' : x === 'light' ? 'Light' : 'Dark'}</button>
          ))}
        </div>
      </section>

      <section className="psec" aria-labelledby="me-coach">
        <h2 className="h" id="me-coach">For coaches</h2>
        <p className="fine">The coach portal shows the logs wrestlers chose to share. It needs the coach code; without it, it shows nothing.</p>
        <a className="btn ghost" href="#coach">Open the coach portal</a>
      </section>

      <p className="fine">Your plan, meals and weights stay on this phone. Nothing goes to your coach unless you turn on sharing.</p>
      <a className="linkbtn" href="#me/plan/ps-reset">Start over</a>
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
