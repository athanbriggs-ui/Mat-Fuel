import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plan as basePlan } from './data/plan';
import { OPTIONS_SHOWN, saltLimit } from './config';
import { carbTiming, dayTarget, hasPhases, phaseTargets } from './lib/calc';
import { computeTargets } from './lib/profile';
import { reference, scaleDay } from './lib/scale';
import { recycleLibrary, resolve, shownKeys } from './lib/options';
import { aiAvailable, aiOn, fetchOptions, AiError, type AiAsk } from './lib/ai';
import { dayState, useAppState, type Action, type AppState } from './state';
import type { AiOption, Profile, ShownOption } from './types';
import { Onboarding } from './components/Onboarding';
import { ProfileView } from './components/ProfileView';
import { seasonEnd, todayIso } from './lib/schedule';
import { eaten, onTrack, planDay, streakOf } from './lib/dayplan';
import { week, weekStart } from './lib/leniency';
import { OpenReminders } from './components/Reminders';
import { addDays, isoDate, parseDate } from './lib/profile';
import { CustomMealSheet } from './components/CustomMeal';
import { CoachView } from './components/Coach';
import { forgetLog } from './lib/share';
import { useShareSync } from './lib/useShare';
import { useMunchSync } from './lib/useMunch';
import { forgetBox, linkAvailable } from './lib/munchmark';
import { MunchLinkBox } from './components/MunchLink';
import { PantryView } from './components/Pantry';
import { brandFoods, fromPantry, pantryUse } from './lib/pantry';
import type { Prefs } from './lib/prefs';
import { activate } from './lib/mysched';
import { applyTeamSched, fetchTeamSched } from './lib/teamsched';
import { fiberBudget } from './lib/guard';
import { go, readRoute, swap, type Route } from './lib/route';
import { Today, relDay, type DayView } from './components/Today';
import { MealIdeas, MealsHead, MyMeals, PlanTip } from './components/Meals';
import { EventPage, ScheduleMain, WeekPage } from './components/ScheduleTab';
import { MeMain, WeightPage } from './components/Me';
import { LogSheet } from './components/LogSheet';
import { FoodTab } from './components/Food';
import { fromMine, type Candidate } from './lib/logfood';
import { TabBar } from './components/TabBar';
import { niceDate } from './lib/schedule';

const REF = reference(basePlan);
const MATCH = basePlan.days.find(d => d.id === 'match');
const BACK_DAYS = 7;   // how far back a day can be opened, to mark what was eaten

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

/** The open screen, from the page's #hash. */
function useRoute(): Route {
  const [h, setH] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setH(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return useMemo(() => readRoute(h), [h]);
}

export default function App() {
  const [s, dispatch] = useAppState();
  const route = useRoute();
  // the coach's team schedule first, then this wrestler's own changes on top
  useMemo(() => { applyTeamSched(s.team); activate(s.sched); }, [s.sched, s.team]);
  // pick up the coach's latest team schedule when the app opens and when it comes back to the front
  useEffect(() => {
    const pull = () => { void fetchTeamSched().then(t => { if (t !== undefined) dispatch({ type: 'team', team: t }); }); };
    pull();
    const vis = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [dispatch]);
  if (route.tab === 'coach') return <CoachView onExit={() => swap('#me')} team={s.team} onTeam={team => dispatch({ type: 'team', team })} />;
  if (!s.profile) return <Onboarding onDone={profile => dispatch({ type: 'profile', profile })} />;
  return <Shell s={s} profile={s.profile} dispatch={dispatch} route={route} />;
}

function Shell({ s, profile, dispatch, route }: { s: AppState; profile: Profile; dispatch: (a: Action) => void; route: Route }) {
  // the plan with the wrestler's own brands: pantry items with label numbers replace the built-in food numbers
  const brands = useMemo(() => brandFoods(basePlan, s.pantry), [s.pantry]);
  const plan = brands.plan;
  const [anyFood, setAnyFood] = useState<Set<string>>(() => new Set());   // date:meal shown with any foods despite "pantry only"
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [msgs, setMsgs] = useState<Record<string, string>>({});
  const [toast, setToast] = useState('');
  const [custom, setCustom] = useState<string | null>(null);   // slot id with the "own meal" sheet open
  const [editMine, setEditMine] = useState<string | undefined>();   // the saved meal opened from My meals to change
  const [log, setLog] = useState<{ slot?: string; pick?: Candidate; scan?: boolean } | null>(null);
  const [planTip, setPlanTip] = useState(false);
  const seeding = useRef(new Set<string>());
  const toastTimer = useRef(0);
  const say = useCallback((m: string) => {
    setToast(m); clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 4000);
  }, []);
  // latest state for async recycling
  const live = useRef(s); live.current = s;

  const targets = useMemo(() => computeTargets(profile), [profile]);   // the everyday targets
  const today = useToday();
  const greet = s.greetedOn !== today;   // the opening reminders, once a day
  const share = useShareSync(s, today);
  const munch = useMunchSync(s, dispatch, today);
  const [pickDate, setPickDate] = useState(today);
  const min = isoDate(addDays(parseDate(today)!, -BACK_DAYS));
  const date = pickDate < min ? today : pickDate;
  const max = useMemo(() => { const end = seasonEnd(), two = isoDate(addDays(parseDate(today)!, 13)); return end > two ? end : two; }, [today, s.sched]);   // eslint-disable-line react-hooks/exhaustive-deps
  // this date's plan: kind of day, targets with leniency and extras, scaled meals
  const dp = useMemo(() => planDay(date, profile, s.flex, targets), [date, profile, s.flex, targets, s.sched]);   // eslint-disable-line react-hooks/exhaustive-deps
  const { day, slots } = dp;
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
  const planned: Record<string, ShownOption | undefined> = {};
  slots.forEach(slot => { const k = ds.sel[slot.id]; const o = k ? resolve(k, slot, plan, pool) : null; if (o) planned[slot.id] = o; });

  const eat = eaten(dp, ds, pool, plan);
  const timing = hasPhases(day) ? carbTiming(slots, eat.bySlot) : null;
  const phase = phaseTargets(slots);
  const matchP = useMemo(() => (MATCH ? dayTarget(scaleDay(MATCH, targets, REF)).P : 0), [targets]);
  const nums = { kcal: dp.targets.kcal, before: phase.before, after: phase.after, split: targets.split, waterOz: targets.waterOz, P: targets.P, matchP };
  const isFlex = (d: string) => week(d, targets, profile.leniency, s.flex[weekStart(d)]).flex === d;
  const v: DayView = { date, today, min, max, dp, ds, shown, planned, eat, timing, phase, nums, isFlex, saltMg: saltLimit(dp.day.id, profile.saltCut) };

  // the streak: a day counts once at least half its meals are eaten or have food logged
  const track = date <= today && onTrack(eat);
  useEffect(() => { if (date <= today && s.done.includes(date) !== track) dispatch({ type: 'done', day: date, on: track }); }, [date, today, track]);   // eslint-disable-line react-hooks/exhaustive-deps
  const streak = s.streakOn ? streakOf(s.done, today) : 0;

  // the meal open in the Meals tab: the one asked for, else the next one not eaten yet
  const [mealSlot, setMealSlot] = useState<string>('');
  const slotNow = slots.some(x => x.id === mealSlot) ? mealSlot : (slots.find(x => !ds.ate[x.id] && !(ds.foods[x.id]?.length)) ?? slots[0]).id;

  const tab = route.tab === 'coach' ? 'me' : route.tab;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [route]);
  // the Food tab logs what was eaten, so it never opens on a day still to come
  useEffect(() => { if (route.tab === 'food' && date > today) setPickDate(today); }, [route.tab, date, today]);

  // With AI on, Gemini builds each day's first options around the teammate's favorites (once per date), when meals are looked at.
  const viewing = route.tab === 'meals' || route.tab === 'today';
  useEffect(() => {
    if (!viewing || !canAi || ds.aiSeeded || seeding.current.has(date) || date < today) return;
    seeding.current.add(date);
    dispatch({ type: 'seeded', day: date });
    void recycle(slots.map(x => x.id), true).finally(() => seeding.current.delete(date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewing, canAi, ds.aiSeeded, date]);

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
          : `That's every built-in option for this meal.${aiAvailable() && !canAi ? ' Turn on AI meal ideas in Me for new ones.' : ''}`;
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
        return { slot, count: cur.sel[id] ? OPTIONS_SHOWN - 1 : OPTIONS_SHOWN, skip: names, fiberMax: fiberBudget(dayId, slot, slots) };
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
      if (auto) { say(err.kind === 'code' ? 'Team code didn’t work, so these are built-in meals. Check it in Me.' : 'Couldn’t reach Gemini, so these are built-in meals. Tap New options to try again.'); return; }
      library(slotIds);
      say(err.kind === 'code' ? 'Team code didn’t work. Check it in Me. Showing built-in options.' : `${err.message || 'AI ideas failed.'}${err.detail ? ` (Google said: ${err.detail})` : ''} Showing built-in options.`);
    } finally {
      setBusy(b => { const n = { ...b }; slotIds.forEach(id => delete n[bkey(id)]); return n; });
    }
  };

  // ---- actions ----
  const planIt = (slot: string, key: string) => {
    const was = ds.sel[slot] === key && !ds.ate[slot];
    dispatch({ type: 'plan', day: date, slot, key });
    if (!was && !s.seen.planTip) { dispatch({ type: 'seen', key: 'planTip' }); setPlanTip(true); }
  };
  const ateIt = (slot: string, key?: string) => {
    if (date > today) return;
    const on = !(ds.ate[slot] && (!key || ds.sel[slot] === key));
    dispatch({ type: 'ate', day: date, slot, key, on });
    if (on) dispatch({ type: 'seen', key: 'ateTip' });
  };
  const toMeals = (slot: string) => { setMealSlot(slot); go('#meals'); };
  const saveWeight = (d: string, lb: number | null) => {
    dispatch({ type: 'weight', day: d, lb });
    const latest = Object.keys(s.weights).filter(k => k !== d).sort().at(-1);
    // the newest weigh-in becomes "weight now", so the plan follows it
    if (lb != null && (!latest || d >= latest)) dispatch({ type: 'profile', profile: { ...profile, weight: lb } });
    if (lb == null && d === Object.keys(s.weights).sort().at(-1) && latest) dispatch({ type: 'profile', profile: { ...profile, weight: s.weights[latest] } });
    say(lb == null ? 'Weight removed.' : 'Weight saved. Your plan uses it now.');
  };
  const addMine = (meal: AiOption, slotId: string, ate = false) => {
    const i = slots.findIndex(x => x.id === slotId);
    dispatch({ type: 'mine', meal, day: date, slot: slotId, keys: i >= 0 ? shown[i].map(o => o.key) : [], ate });
  };

  // ---- screens ----
  let screen: React.ReactNode;
  let bar = true;
  if (route.tab === 'meals' && route.sub === 'pantry') {
    screen = (
      <PantryView head={<MealsHead sub="pantry" />} items={s.pantry} profile={profile} plan={plan} canAi={canAi} say={say}
        onAdd={items => dispatch({ type: 'pantryAdd', items })}
        onRemove={id => dispatch({ type: 'pantryRemove', id })}
        used={brands.used} onLabel={(id, serving, label) => { dispatch({ type: 'pantryLabel', id, serving, label }); say(label ? 'Label saved. Meals with this food use it now.' : 'Label removed.'); }}
        onClear={() => dispatch({ type: 'pantryClear' })}
        onOut={(id, out) => { dispatch({ type: 'pantryOut', id, out }); say(out ? 'Marked out of stock. Meal ideas skip it for now.' : 'Back in stock.'); }}
        onOnly={only => { setAnyFood(new Set()); dispatch({ type: 'profile', profile: { ...profile, pantry: { only } } }); }} />
    );
  } else if (route.tab === 'meals' && route.sub === 'mine') {
    const cur = slots.find(x => x.id === slotNow)!;
    screen = (
      <MyMeals mine={Object.values(s.mine)} slotLabel={`${cur.label}, ${relDay(date, today).toLowerCase()}`}
        onPlan={key => { const m = s.mine[key]; if (m) { addMine(m, cur.id); if (!s.seen.planTip) { dispatch({ type: 'seen', key: 'planTip' }); setPlanTip(true); } say(`Planned for ${cur.label.toLowerCase()}.`); } }}
        onLog={key => { const m = s.mine[key]; if (m) { if (date > today) setPickDate(today); setLog({ slot: cur.id, pick: fromMine(m) }); } }}
        onEdit={key => { setEditMine(key); setCustom(cur.id); }}
        onNew={() => { setEditMine(undefined); setCustom(cur.id); }} onDelete={key => dispatch({ type: 'unmine', key })} />
    );
  } else if (route.tab === 'meals') {
    screen = (
      <MealIdeas v={v} slot={slotNow} onSlot={setMealSlot} onDate={setPickDate} canAi={canAi} busy={busy} msgs={msgs}
        pantryOnly={id => use.only && !anyFood.has(`${date}:${id}`)}
        onAnyFood={id => { setAnyFood(a => new Set(a).add(`${date}:${id}`)); dispatch({ type: 'shown', day: date, slots: { [id]: { keys: [], off: 0 } } }); }}
        onPlan={planIt} onAte={ateIt} onRecycle={ids => void recycle(ids)} onCustom={id => setCustom(id)}
        season={s.season} onSeason={(key, id) => dispatch({ type: 'season', key, id })}
        isSaved={o => Object.values(s.mine).some(m => m.name.toLowerCase() === o.name.toLowerCase())}
        onSave={o => {
          const key = `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          dispatch({ type: 'mine', meal: { key, name: o.name, lines: o.lines, P: o.macros.P, C: o.macros.C, F: o.macros.F, why: o.why,
            ...(o.grams ? { grams: o.grams } : {}), ...(o.fiber != null ? { fiber: o.fiber } : {}), ...(o.Na != null ? { Na: o.Na } : {}), ...(o.detail ? { detail: o.detail } : {}) } });
          say(`Saved to My meals. Log it any time from Food or the + button.`);
        }} />
    );
  } else if (route.tab === 'schedule' && route.sub === 'week') {
    screen = <WeekPage sched={s.sched} weight={profile.weight} onSched={sched => dispatch({ type: 'sched', sched })} say={say} />;
  } else if (route.tab === 'schedule' && route.sub === 'event') {
    screen = <EventPage key={route.id} id={route.id!} sched={s.sched} today={today} onSched={sched => dispatch({ type: 'sched', sched })} say={say} />;
  } else if (route.tab === 'schedule') {
    screen = <ScheduleMain sched={s.sched} today={today} weight={profile.weight} teamAt={s.team?.at} onSched={sched => { dispatch({ type: 'sched', sched }); say('Saved. Your plan for that day is updated.'); }}
      onOpenDay={d => { setPickDate(d); go('#today'); }} />;
  } else if (route.tab === 'me' && route.sub === 'weight') {
    screen = <WeightPage today={today} weights={s.weights} goal={profile.goalWeight} onSave={saveWeight} />;
  } else if (route.tab === 'me' && route.sub === 'page') {
    bar = false;
    screen = (
      <ProfileView key={route.page + (route.focus ?? '')} page={route.page} focus={route.focus} profile={profile} theme={s.theme} shareStatus={share.status}
        onTheme={theme => dispatch({ type: 'theme', theme })}
        streakOn={s.streakOn} onStreak={on => dispatch({ type: 'streakOn', on })}
        munch={linkAvailable() ? (
        <MunchLinkBox link={s.munch} err={munch.err} say={say}
          onConnect={code => dispatch({ type: 'munchLink', code })}
          onCheck={() => { void munch.pull(); say('Checking Munchmark…'); }}
          onDisconnect={() => {
            const old = s.munch?.code;
            dispatch({ type: 'munchLink', code: null });
            if (old) void forgetBox(old).catch(() => {});
            say('Disconnected. Foods already brought over stay. Turn it off in Munchmark too.');
          }} />
      ) : undefined}
        onSave={(p, quiet) => {
          dispatch({ type: 'profile', profile: p });
          if (profile.share.on && !p.share.on) {
            // they stopped sharing: delete the log from the team server
            share.reset();
            forgetLog(profile.share.code, s.device).then(() => say('Saved. Your log is deleted from the team server.'),
              e => say(`Saved, but the log couldn’t be deleted yet: ${(e as Error).message}`));
          } else if (p.share.on && !profile.share.on) say('Saved. Sharing with your coach is on.');
          else if (!quiet) say('Saved. Your plan is updated.');
        }}
        onBack={() => (history.length > 1 ? history.back() : swap('#me'))}
        onStartOver={() => {
          if (profile.share.on) { share.reset(); void forgetLog(profile.share.code, s.device).catch(() => {}); }
          if (s.munch) void forgetBox(s.munch.code).catch(() => {});
          dispatch({ type: 'resetAll' });
          swap('#today');
        }} />
    );
  } else if (route.tab === 'me') {
    const last = Object.keys(s.weights).sort().at(-1);
    screen = <MeMain profile={profile} t={targets}
      lastWeight={last ? `${s.weights[last]} lb on ${last === today ? 'today' : niceDate(last)}` : undefined} />;
  } else if (route.tab === 'food') {
    const fdate = date;
    screen = (
      <FoodTab date={fdate} title={relDay(fdate, today)} canPrev={fdate > min} canNext={fdate < today}
        onDay={n => setPickDate(isoDate(addDays(parseDate(fdate)!, n)))}
        slots={slots} start={slots.find(x => !ds.ate[x.id] && !(ds.foods[x.id]?.length))?.id}
        planned={planned} ate={ds.ate} foods={ds.foods} totals={eat.totals} target={eat.target}
        recent={s.recent} favorites={s.favorites} mine={Object.values(s.mine)} server={aiAvailable()}
        onSearch={slot => setLog({ slot })} onScan={slot => setLog({ slot, scan: true })} onPick={(slot, pick) => setLog({ slot, pick })}
        onAdd={(slot, food) => { dispatch({ type: 'logFood', day: fdate, slot, food }); say(`Added ${food.name} to ${slots.find(x => x.id === slot)?.label.toLowerCase()}.`); }}
        onEdit={(slot, food) => dispatch({ type: 'editFood', day: fdate, slot, food })}
        onMove={(from, to, id) => dispatch({ type: 'moveFood', day: fdate, from, to, id })}
        onRemove={(slot, id) => { dispatch({ type: 'unlogFood', day: fdate, slot, id }); say('Removed.'); }}
        onFav={food => { const on = !s.favorites.some(f => f.name.toLowerCase() === food.name.toLowerCase() && f.amount === food.amount); dispatch({ type: 'fav', food }); say(on ? `${food.name} is in your favorites.` : 'Removed from favorites.'); }}
        onSplit={(slot, foods) => { dispatch({ type: 'splitMeal', day: fdate, slot, foods }); say('Split into its foods. Tap one to change it.'); }}
        onAte={slot => ateIt(slot)} />
    );
  } else {
    screen = (
      <Today v={v} streak={streak} seen={s.seen}
        onDate={setPickDate} onLog={slot => setLog({ slot })} onMeals={toMeals} onAte={slot => ateIt(slot)}
        onUnlog={(slot, id) => dispatch({ type: 'unlogFood', day: date, slot, id })}
        onWater={d => dispatch({ type: 'water', day: date, delta: d })}
        onReset={() => { dispatch({ type: 'resetDay', day: date }); say(`${relDay(date, today)} is cleared.`); }}
        onFlex={() => dispatch({ type: 'flex', week: weekStart(date), day: date })}
        onSeen={key => dispatch({ type: 'seen', key })} />
    );
  }

  const ci = custom ? slots.findIndex(x => x.id === custom) : -1;
  const customSlot = ci >= 0 ? slots[ci] : null;
  const logDate = date > today ? today : date;
  return (
    <>
      {screen}
      {bar && <TabBar tab={tab} onLog={() => { if (date > today) setPickDate(today); setLog({}); }} />}
      {log && logDate === date && (
        <LogSheet when={relDay(date, today).toLowerCase()} slots={slots} start={log.slot ?? slots.find(x => !ds.ate[x.id] && !(ds.foods[x.id]?.length))?.id}
          planned={planned} ate={ds.ate} foods={ds.foods} canAi={canAi} profile={profile}
          src={{ foods: plan.foods, pantry: s.pantry, mine: Object.values(s.mine), recent: s.recent }}
          onLog={(slot, food) => dispatch({ type: 'logFood', day: date, slot, food })}
          onUnlog={(slot, id) => dispatch({ type: 'unlogFood', day: date, slot, id })}
          onAte={slot => ateIt(slot)}
          pick={log.pick} scan={log.scan} favorites={s.favorites} onFav={food => dispatch({ type: 'fav', food })}
          onClose={() => setLog(null)} />
      )}
      {customSlot && (
        <CustomMealSheet slot={customSlot} saved={Object.values(s.mine)} canAi={canAi} profile={profile} foods={plan.foods} edit={editMine}
          onClose={() => { setCustom(null); setEditMine(undefined); }}
          onSave={meal => {
            if (editMine) { dispatch({ type: 'mine', meal }); say('Saved.'); }
            else { addMine(meal, customSlot.id); say('Saved to your meals and planned. Tap Ate this once you’ve eaten it.'); }
            setCustom(null); setEditMine(undefined);
          }}
          onAdd={key => { const meal = s.mine[key]; if (meal) { addMine(meal, customSlot.id); setCustom(null); } }}
          onDelete={key => dispatch({ type: 'unmine', key })} />
      )}
      {planTip && <PlanTip onClose={() => setPlanTip(false)} />}
      {greet && <OpenReminders profile={profile} onClose={() => dispatch({ type: 'greeted', day: today })}
        onSave={reminders => dispatch({ type: 'profile', profile: { ...profile, reminders } })} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
