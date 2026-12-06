// Sends the wrestler's log to the team server for the coach, when sharing is on: a little after something
// changes, and right away when the app goes to the background. Skips it when nothing changed.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppState } from '../state';
import { buildShared, dropForget, hash, lastSent, markSent, retryForget, shareReady, syncLog, type Shared } from './share';

const WAIT = 20e3;

export function useShareSync(s: AppState, today: string) {
  const [status, setStatus] = useState<{ at?: string; err?: string }>(() => ({ at: lastSent()?.at }));
  const pending = useRef<{ h: string; data: Shared } | null>(null);
  const live = useRef(s); live.current = s;
  const timer = useRef(0);
  const on = shareReady(s.profile);

  const flush = useCallback(async (keepalive = false) => {
    clearTimeout(timer.current);
    const job = pending.current, p = live.current.profile;
    if (!job || !p || !shareReady(p) || job.h === lastSent()?.hash) return;
    try {
      await syncLog(p, live.current.device, job.data, keepalive);
      markSent(job.h);
      dropForget();   // sharing again: an old "delete my log" must not delete this one
      setStatus({ at: new Date().toISOString() });
    } catch (e) {
      setStatus(st => ({ ...st, err: (e as Error).message }));
    }
  }, []);

  useEffect(() => {
    if (!on) { pending.current = null; return; }
    const data = buildShared(s, today);
    if (!data) return;
    const h = hash(JSON.stringify([s.profile!.share.name.trim(), data]));
    pending.current = { h, data };
    if (h === lastSent()?.hash) return;
    clearTimeout(timer.current);
    // the first time, send right away; after that, wait for a pause in tapping
    timer.current = window.setTimeout(() => { void flush(); }, lastSent() ? WAIT : 500);
    return () => clearTimeout(timer.current);
  }, [s, today, on, flush]);

  // a "delete my log" that couldn't reach the server last time
  useEffect(() => { if (!shareReady(live.current.profile)) retryForget(); }, []);

  useEffect(() => {
    const away = () => { if (document.visibilityState === 'hidden') void flush(true); };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, [flush]);

  const reset = useCallback(() => { markSent(null); setStatus({}); }, []);
  return { status, flush, reset };
}
