// Profile: "Share with my coach". Off until the wrestler turns it on; turning it off deletes the log from the team server.
import { useEffect, useState } from 'react';
import type { Profile } from '../types';
import { checkShare, shareAvailable } from '../lib/share';
import { serverNeedsCode } from '../lib/ai';

const when = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }); };

export function ShareBox({ value, onChange, teamCode, saved, status }: {
  value: Profile['share']; onChange: (v: Profile['share']) => void; teamCode: string;
  saved: Profile['share']; status: { at?: string; err?: string };
}) {
  const [ok, setOk] = useState(false);
  const [state, setState] = useState<'idle' | 'checking' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  useEffect(() => { let on = true; void serverNeedsCode().then(n => on && setNeedsCode(n)); return () => { on = false; }; }, []);
  if (!shareAvailable()) return null;
  const code = value.code || teamCode;
  const turnOn = async () => {
    setState('checking'); setErr('');
    try { await checkShare(code); onChange({ ...value, code, on: true, name: value.name.trim() }); setState('idle'); }
    catch (e) { setState('error'); setErr((e as Error).message); }
  };
  return (
    <div className="share-box">
      <h2 className="h" id="ps-share">Share with your coach</h2>
      <p className="fine">Your coach sees your weigh-ins, goal weight and date, your calorie, protein and water targets, and the meals and water you log (the last two weeks; weigh-ins for two months). Teammates can’t see it. Your favorite foods, foods you avoid and your reminders aren’t sent. Turn it off any time and it’s deleted from the team server.</p>
      {value.on ? (
        <>
          <p className="notice good">Sharing is on as <b>{value.name}</b>.{!saved.on ? ' It starts when you save.' : ''}</p>
          <div className="field">
            <label htmlFor="share-name">Your name <span className="hint">(so your coach knows who you are)</span></label>
            <input id="share-name" type="text" autoComplete="name" maxLength={40} value={value.name} onChange={e => onChange({ ...value, name: e.target.value })} />
          </div>
          {saved.on && (status.err ? <p className="err" role="status">Last try didn’t send: {status.err}</p>
            : status.at ? <p className="fine" role="status">Last sent to your coach: {when(status.at)}. New logs send a few seconds after you tap.</p> : null)}
          <button type="button" className="btn ghost" onClick={() => onChange({ ...value, on: false })}>Stop sharing and delete my log</button>
        </>
      ) : (
        <>
          {saved.on && <p className="notice warn">Sharing stops and your log is deleted from the team server when you save.</p>}
          <label className="check-row"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /> I’m 18 or older, or a parent or guardian said it’s OK</label>
          <div className="field">
            <label htmlFor="share-name">Your name <span className="hint">(so your coach knows who you are)</span></label>
            <input id="share-name" type="text" autoComplete="name" maxLength={40} value={value.name} onChange={e => onChange({ ...value, name: e.target.value })} />
          </div>
          {needsCode && (
            <div className="field">
              <label htmlFor="share-code">Team code <span className="hint">(from your coach)</span></label>
              <input id="share-code" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={60} value={code}
                onChange={e => onChange({ ...value, code: e.target.value })} />
            </div>
          )}
          <button type="button" className="btn primary" disabled={!ok || !value.name.trim() || state === 'checking'} onClick={turnOn}>
            {state === 'checking' ? <><span className="spin" /> Checking…</> : 'Share with my coach'}
          </button>
          {state === 'error' && <p className="err" role="alert">{err}</p>}
        </>
      )}
      <a className="linkbtn" href="#coach">Coach? Open the coach view</a>
    </div>
  );
}
