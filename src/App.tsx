import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plan as basePlan } from './data/plan';
import { FOOTER, OPTIONS_SHOWN } from './config';
import { carbTiming, dayExtras, dayTarget, dayTotals, hasPhases, phaseTargets } from './lib/calc';
import { computeTargets } from './lib/profile';
import { reference, scaleDay } from './lib/scale';
import { recycleLibrary, resolve, shownKeys } from './lib/options';
import { aiAvailable, aiOn, fetchOptions, AiError, type AiAsk } from './lib/ai';
import { personalize } from './lib/text';
import { dayState, useAppState, type Action, type AppState } from './state';
import type { Macros3, Profile, ShownOption } from './types';
import { Onboarding } from './components/Onboarding';
import { ProfileView } from './components/ProfileView';
import { BottomBar, Header, MealSection, TopBar, TotalsCard, WaterCard } from './components/PlanParts';
import { DayNav, TeamSchedule } from './components/DayNav';
import { dayNotes, niceDate, seasonEnd, todayIso } from './lib/schedule';
import { planDay } from './lib/dayplan';
import { week, weekStart } from './lib/leniency';
import { fmt } from './lib/calc';
import { OpenReminders } from './components/Reminders';
import { WeightCard } from './components/WeightLog';
import { addDays, isoDate, parseDate } from './lib/profile';
import { Recycle, Sparkle } from './components/Icons';
import { CustomMealSheet } from './components/CustomMeal';
import { CoachView } from './components/Coach';
import { forgetLog } from './lib/share';
import { useShareSync } from './lib/useShare';
import { PantryView } from './components/Pantry';
import { brandFoods, fromPantry, pantryUse } from './lib/pantry';
import type { Prefs } from './lib/prefs';

const REF = reference(basePlan);
const MATCH = basePlan.days.find(d => d.id === 'match');

/** Today's date (yyyy-mm-dd), kept current if the app stays open past midnight. */
function useToday() {
  const [t, setT] = useState(todayIso);
  useEffect(() => {
    const check = () => setT(todayIso());
    const id = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, []);
  return t;
}

/** The page's #hash: #coach opens the coach view. */
function useHash() {
  const [h, setH] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setH(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return h;
}

export default function App() {
  const [s, dispatch] = useAppState();
  const hash = useHash();
  if (hash === '#coach') return <CoachView onExit={() => { history.replaceState(null, '', location.pathname + location.search); window.dispatchEvent(new HashChangeEvent('hashchange')); }} />;
  if (!s.profile) return <Onboarding onDone={profile => dispatch({ type: 'profile', profile })} />;
  return <Planner s={s} profile={s.profile} dispatch={dispatch} />;
}

function Planner({ s, profile, dispatch }: { s: AppState; profile: Profile; dispatch: (a: Action) => void }) {
  const [view, setView] = useState<'plan' | 'profile' | 'pantry'>('plan');
  // the plan with the wrestler's own brands: pantry items with label numbers replace the built-in food numbers
  const brands = useMemo(() => brandFoods(basePlan, s.pantry), [s.pantry]);
  const plan = brands.plan;
  const [anyFood, setAnyFood] = useState<Set<string>>(() => new Set());   // date:meal shown with any foods despite "pantry only"
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [msgs, setMsgs] = useState<Record<string, string>>({});
  const [toast, setToast] = useState('');
  const [custom, setCustom] = useState<string | null>(null);   // slot id with the "own meal" sheet open
  const [greet, setGreet] = useState(true);   // the three reminders, once each time the app opens
  const seeding = useRef(new Set<string>());
  const toastTimer = useRef(0);
  const say = useCallback((m: string) => {
    setToast(m); clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 4000);
  }, []);
  // latest state for async recycling
  const live = useRef(s); live.current = s;

  const targets = useMemo(() => computeTargets(profile), [profile]);   // the everyday targets
  // The schedule decides the day: open on today, step through the days up to each weigh-in.
  const today = useToday();
  const share = useShareSync(s, today);
  const [pickDate, setPickDate] = useState(today);
  const date = pickDate < today ? today : pickDate;
  const maxDate = useMemo(() => { const end = seasonEnd(), two = isoDate(addDays(parseDate(today)!, 13)); return end > two ? end : two; }, [today]);
  // this date's plan: kind of day, targets with leniency, scaled meals
  const dp = useMemo(() => planDay(date, profile, s.flex, targets), [date, profile, s.flex, targets]);
  const { info, day, slots, lean } = dp;
  const ds = dayState(s, date);
  const canAi = aiOn(profile);
  // every non-library option: Gemini's ideas and the teammate's own meals
  const pool = useMemo(() => ({ ...s.ai, ...s.mine }), [s.ai, s.mine]);
  const poolNow = () => ({ ...live.current.ai, ...live.current.mine });
  // the pantry, when there is one: built-in meals from it rank first, or are the only ones with "pantry only"
  const use = useMemo(() => pantryUse(s.pantry, profile.pantry.only), [s.pantry, profile.pantry.only]);
  const prefs: Prefs = useMemo(() => ({ ...profile, pantryUse: use }), [profile, use]);
  const prefsAny: Prefs = useMemo(() => ({ ...profile, pantryUse: { ...use, only: false } }), [profile, use]);
  const prefsFor = (slotId: string, d = date) => (anyFood.has(`${d}:${slotId}`) ? prefsAny : prefs);
  const tagPantry = (o: ShownOption): ShownOption => ({
    ...o, pantry: o.source === 'library' ? use.count > 0 && fromPantry(plan.options[o.key.slice(4)] ?? { items: [['?', 1]] }, use) : o.source === 'ai' && !!pool[o.key]?.pantry,
  });

  const shown = slots.map(slot => {
    const keys = shownKeys(ds.shown[slot.id], ds.sel[slot.id], day.id, slot, prefsFor(slot.id), plan, pool);
    return keys.map(k => resolve(k, slot, plan, pool)).filter(o => o !== null).map(tagPantry);
  });
  const picked: Record<string, Macros3 | undefined> = {};
  const pickedShown: Record<string, ShownOption | undefined> = {};
  slots.forEach(slot => { const k = ds.sel[slot.id]; const o = k ? resolve(k, slot, plan, pool) : null; if (o) { picked[slot.id] = o.macros; pickedShown[slot.id] = o; } });

  const target = dayTarget(slots);
  const totals = dayTotals(slots, picked);
  const extras = dayExtras(slots, pickedShown);
  const phased = hasPhases(day);
  const timing = phased ? carbTiming(slots, picked) : null;
  const phase = phaseTargets(slots);
  const matchP = useMemo(() => (MATCH ? dayTarget(scaleDay(MATCH, targets, REF)).P : 0), [targets]);
  const nums = { kcal: dp.targets.kcal, before: phase.before, after: phase.after, split: targets.split, waterOz: targets.waterOz, P: targets.P, matchP };
  const waterTarget = dp.waterTarget;

  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);

  // With AI on, Gemini builds each day's first options around the teammate's favorites (once per date).
  useEffect(() => {
    if (view !== 'plan' || !canAi || ds.aiSeeded || seeding.current.has(date)) return;
    seeding.current.add(date);
    dispatch({ type: 'seeded', day: date });
    void recycle(slots.map(x => x.id), true).finally(() => seeding.current.delete(date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, canAi, ds.aiSeeded, date]);

  /** Swap in new options for some meals of the open day: Gemini when it's on, else the next built-in ones. */
  const recycle = async (slotIds: string[], auto = false) => {
    const dayId = day.id, sk = date;   // the day type ranks built-in meals; the date keys what's saved
    const bkey = (id: string) => `${sk}:${id}`;
    if (slotIds.some(id => busy[bkey(id)])) return;
    setMsgs(m => { const n = { ...m }; slotIds.forEach(id => delete n[bkey(id)]); return n; });

    const library = (ids: string[]) => {
      const cur = dayState(live.current, sk);
      const update: Record<string, { keys: string[]; off: number }> = {};
      const out: Record<string, string> = {};
      for (const id of ids) {
        const slot = slots.find(x => x.id === id)!;
        const pf = prefsFor(id, sk);
        const curKeys = shownKeys(cur.shown[id], cur.sel[id], dayId, slot, pf, plan, poolNow());
        const r = recycleLibrary(dayId, slot, pf, plan, curKeys, cur.sel[id], cur.off[id] ?? 0);
        update[id] = { keys: r.keys, off: r.offset };
        if (r.exhausted) out[bkey(id)] = pf.pantryUse?.only
          ? 'That’s every built-in meal your pantry makes for this one. Add foods in Pantry for more.'
          : `That's every built-in option for this meal.${aiAvailable() && !canAi ? ' Turn on AI meal ideas in Profile for new ones.' : ''}`;
      }
      dispatch({ type: 'shown', day: sk, slots: update });
      if (Object.keys(out).length && ids.length === 1) setMsgs(m => ({ ...m, ...out }));
    };

    if (!canAi) { library(slotIds); return; }

    setBusy(b => ({ ...b, ...Object.fromEntries(slotIds.map(id => [bkey(id), true])) }));
    try {
      const cur = dayState(live.current, sk);
      const asks: AiAsk[] = slotIds.map(id => {
        const slot = slots.find(x => x.id === id)!;
        const pl = poolNow();
        const keys = shownKeys(cur.shown[id], cur.sel[id], dayId, slot, prefsFor(id, sk), plan, pl);
        const names = keys.map(k => resolve(k, slot, plan, pl)?.name).filter((x): x is string => !!x);
        return { slot, count: cur.sel[id] ? OPTIONS_SHOWN - 1 : OPTIONS_SHOWN, skip: names };
      });
      // the pantry goes along: as the only foods to use, or as foods to use first
      const onlyNow = slotIds.every(id => !anyFood.has(`${sk}:${id}`));
      const got = await fetchOptions({ ...profile, pantry: { only: profile.pantry.only && onlyNow } }, day, asks, live.current.pantry);
      const now = dayState(live.current, sk);
      const update: Record<string, { keys: string[] }> = {};
      const add = Object.values(got).flat();
      const short: string[] = [];
      for (const a of asks) {
        const same = (n: string) => a.skip.some(x => x.toLowerCase() === n.toLowerCase());
        const fresh = (got[a.slot.id] || []).filter(o => !same(o.name)).map(o => o.key);
        const sel = now.sel[a.slot.id];
        let keys = sel ? [sel, ...fresh] : fresh;
        if (fresh.length < a.count) {
          // Gemini sent fewer good ones than asked: top up from the library
          const lib = recycleLibrary(dayId, a.slot, prefsFor(a.slot.id, sk), plan, [], sel, now.off[a.slot.id] ?? 0).keys.filter(k => !keys.includes(k));
          keys = [...keys, ...lib].slice(0, OPTIONS_SHOWN);
          short.push(a.slot.id);
        }
        update[a.slot.id] = { keys };
      }
      dispatch({ type: 'shown', day: sk, slots: update, add });
      if (short.length === asks.length && add.length === 0) say('Gemini didn’t send usable ideas this time, so here are built-in ones.');
    } catch (e) {
      const err = e as AiError;
      if (auto) { say(err.kind === 'code' ? 'Team code didn’t work, so these are built-in meals. Check it in Profile.' : 'Couldn’t reach Gemini, so these are built-in meals. Tap New options to try again.'); return; }
      library(slotIds);
      say(err.kind === 'code' ? 'Team code didn’t work. Check it in Profile. Showing built-in options.' : `${err.message || 'AI ideas failed.'} Showing built-in options.`);
    } finally {
      setBusy(b => { const n = { ...b }; slotIds.forEach(id => delete n[bkey(id)]); return n; });
    }
  };

  if (view === 'pantry') {
    return (
      <>
        <PantryView items={s.pantry} profile={profile} plan={plan} canAi={canAi} say={say}
          onBack={() => setView('plan')}
          onAdd={items => dispatch({ type: 'pantryAdd', items })}
          onRemove={id => dispatch({ type: 'pantryRemove', id })}
          used={brands.used} onLabel={(id, serving, label) => { dispatch({ type: 'pantryLabel', id, serving, label }); say(label ? 'Label saved. Meals with this food use it now.' : 'Label removed.'); }}
          onClear={() => dispatch({ type: 'pantryClear' })}
          onOnly={only => { setAnyFood(new Set()); dispatch({ type: 'profile', profile: { ...profile, pantry: { only } } }); }} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </>
    );
  }

  if (view === 'profile') {
    return (
      <ProfileView profile={profile} theme={s.theme} shareStatus={share.status}
        onTheme={theme => dispatch({ type: 'theme', theme })}
        onSave={p => {
          dispatch({ type: 'profile', profile: p });
          if (profile.share.on && !p.share.on) {
            // they stopped sharing: delete the log from the team server
            share.reset();
            forgetLog(profile.share.code, s.device).then(() => say('Saved. Your log is deleted from the team server.'),
              e => say(`Saved, but the log couldn’t be deleted yet: ${(e as Error).message}`));
          } else say(p.share.on && !profile.share.on ? 'Saved. Sharing with your coach is on.' : 'Saved. Your plan is updated.');
        }}
        onBack={() => setView('plan')}
        onStartOver={() => {
          if (profile.share.on) { share.reset(); void forgetLog(profile.share.code, s.device).catch(() => {}); }
          dispatch({ type: 'resetAll' });
        }} />
    );
  }

  const anyBusy = slots.some(sl => busy[`${date}:${sl.id}`]);
  const ci = custom ? slots.findIndex(x => x.id === custom) : -1;
  const customSlot = ci >= 0 ? slots[ci] : null;
  const addMine = (meal: typeof s.mine[string]) => {
    if (!customSlot) return;
    dispatch({ type: 'mine', meal, day: date, slot: customSlot.id, keys: shown[ci].map(o => o.key) });
    setCustom(null);
  };
  return (
    <>
      <main className="app">
        <TopBar onProfile={() => setView('profile')} onPantry={() => setView('pantry')} pantryCount={s.pantry.length} />
        <Header t={targets} weight={profile.weight} goalWeight={profile.goalWeight} goalDate={profile.goalDate} />
        <DayNav date={date} today={today} max={maxDate} onDate={setPickDate}
          isFlex={d => week(d, targets, profile.leniency, s.flex[weekStart(d)]).flex === d} />

        <section className="sec" aria-labelledby="why-h">
          <h2 className="h" id="why-h">Why this day · {day.title}</h2>
          <p className="notice">{personalize(day.why, nums)}</p>
          {dayNotes(info).map((n, i) => <p key={i} className="notice warn">{n}</p>)}
          {lean.role === 'flex' && (
            <p className="notice good"><b>Flex day:</b> about {fmt(lean.week.bonus)} more calories than usual ({fmt(dp.targets.kcal)} today), paid for by eating {lean.week.cut} fewer on the other days this week. Enjoy it with friends and family, and still get your protein in.</p>
          )}
          {lean.role === 'cut' && lean.week.flex && (
            <p className="notice"><b>Leniency:</b> {lean.week.cut} fewer calories today ({fmt(dp.targets.kcal)}) so your flex day, {niceDate(lean.week.flex)}, can have about {fmt(lean.week.bonus)} more.
              {lean.week.flexible.includes(date) && <> <button type="button" className="linkbtn" onClick={() => dispatch({ type: 'flex', week: weekStart(date), day: date })}>Make this my flex day this week</button></>}
            </p>
          )}
        </section>

        {date <= today && (
          <WeightCard date={date} today={today} weights={s.weights} goal={profile.goalWeight}
            onSave={lb => {
              dispatch({ type: 'weight', day: date, lb });
              const latest = Object.keys(s.weights).filter(k => k !== date).sort().at(-1);
              // the newest weigh-in becomes "weight now", so the plan follows it
              if (lb != null && (!latest || date >= latest)) dispatch({ type: 'profile', profile: { ...profile, weight: lb } });
              say(lb == null ? 'Weight removed.' : 'Weight saved. Your plan uses it now.');
            }} />
        )}

        <TotalsCard totals={totals} target={target} timing={timing} phase={phase} bigCut={targets.bigCut} extras={extras} lowFiber={['t3', 't2', 't1', 'dual', 'match'].includes(day.id)}
          onReset={() => dispatch({ type: 'resetDay', day: date })} />

        <section className="sec" aria-label="Meals">
          <div className="sec-head">
            <h2 className="h">Meals</h2>
            <button type="button" className="btn ghost sm" disabled={anyBusy} onClick={() => recycle(slots.map(x => x.id))}>
              {canAi ? <Sparkle /> : <Recycle />}{anyBusy ? 'Finding…' : 'New ideas for every meal'}
            </button>
          </div>
          {anyBusy && <p className="notice ai-wait" role="status"><span className="spin" /> Asking Gemini for meals built around your favorites…</p>}
          {slots.map((slot, i) => (
            <MealSection key={`${date}:${slot.id}`} dayId={date} slot={{ ...slot, why: personalize(slot.why, nums) }} options={shown[i]}
              selected={ds.sel[slot.id]} canAi={canAi} busy={!!busy[`${date}:${slot.id}`]} msg={msgs[`${date}:${slot.id}`]}
              pantryOnly={use.only && !anyFood.has(`${date}:${slot.id}`)}
              onAnyFood={() => { setAnyFood(a => new Set(a).add(`${date}:${slot.id}`)); dispatch({ type: 'shown', day: date, slots: { [slot.id]: { keys: [], off: 0 } } }); }}
              onPick={key => dispatch({ type: 'pick', day: date, slot: slot.id, key })}
              onRecycle={() => recycle([slot.id])} onCustom={() => setCustom(slot.id)}
              season={s.season} onSeason={(key, id) => dispatch({ type: 'season', key, id })} />
          ))}
        </section>

        <WaterCard oz={ds.water} target={waterTarget} why={personalize(day.water.why, nums)} onAdd={d => dispatch({ type: 'water', day: date, delta: d })} />

        <section className="sec" aria-labelledby="tips-h">
          <h2 className="h" id="tips-h">Tips</h2>
          <ul className="tips">{day.tips.map((t, i) => <li key={i}>{personalize(t, nums)}</li>)}</ul>
        </section>

        <TeamSchedule today={today} onDate={setPickDate} />

        <p className="foot">{FOOTER}</p>
      </main>
      <BottomBar totals={totals} target={target} timing={timing} bigCut={targets.bigCut} />
      {customSlot && (
        <CustomMealSheet slot={customSlot} saved={Object.values(s.mine)} canAi={canAi} profile={profile} foods={plan.foods}
          onClose={() => setCustom(null)}
          onSave={meal => { addMine(meal); say('Saved to your meals and picked.'); }}
          onAdd={key => { const meal = s.mine[key]; if (meal) addMine(meal); }}
          onDelete={key => dispatch({ type: 'unmine', key })} />
      )}
      {greet && <OpenReminders profile={profile} onClose={() => setGreet(false)}
        onSave={reminders => dispatch({ type: 'profile', profile: { ...profile, reminders } })} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
