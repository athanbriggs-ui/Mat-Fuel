// Picks up what was logged in Munchmark, when the link is on: when the app opens, when it comes back to the
// front, and every few minutes while it's open. Only new mail is applied.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action, AppState } from '../state';
import type { LoggedFood } from '../types';
import { planDay } from './dayplan';
import { computeTargets } from './profile';
import { fetchBox, foodsFor, linkAvailable } from './munchmark';

const EVERY = 20e3;   // while the app is open and on screen

export function useMunchSync(s: AppState, dispatch: (a: Action) => void, today: string) {
  const [err, setErr] = useState('');
  const live = useRef(s); live.current = s;
  const busy = useRef(false);
  const code = s.munch?.code ?? '';

  const pull = useCallback(async () => {
    const st = live.current, p = st.profile, link = st.munch;
    if (!link || !p || !linkAvailable() || busy.current) return;
    busy.current = true;
    try {
      const box = await fetchBox(link.code);
      setErr('');
      const now = live.current;
      if (!box.at || box.at === now.munch?.at || now.munch?.code !== link.code) return;
      const t = computeTargets(p);
      const days: Record<string, { foods: Record<string, LoggedFood[]>; water: number }> = {};
      for (const [date, d] of Object.entries(box.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) continue;
        const slots = planDay(date, p, now.flex, t).slots;
        days[date] = { foods: foodsFor(d, slots, now.munch?.skip), water: Number(d.water) || 0 };
      }
      dispatch({ type: 'munchSync', at: box.at, days });
      // a morning weigh-in from Munchmark: logged here too, and the newest one becomes "weight now"
      const latest = Object.keys(now.weights).sort().at(-1);
      let newest: [string, number] | null = null;
      for (const [date, d] of Object.entries(box.days).sort(([a], [b]) => a.localeCompare(b))) {
        const lb = Number(d.weight);
        if (!(lb >= 50 && lb <= 600) || date > today) continue;
        if (now.weights[date] !== lb) dispatch({ type: 'weight', day: date, lb });
        if (!latest || date >= latest) newest = [date, lb];
      }
      if (newest && live.current.profile && live.current.profile.weight !== newest[1]) dispatch({ type: 'profile', profile: { ...live.current.profile, weight: newest[1] } });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      busy.current = false;
    }
  }, [dispatch, today]);

  useEffect(() => {
    if (!code) return;
    void pull();
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void pull(); }, EVERY);
    const back = () => { if (document.visibilityState === 'visible') void pull(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', back); };
  }, [code, pull]);

  return { err, pull };
}
