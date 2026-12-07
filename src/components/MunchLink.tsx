// Me → Munchmark: connect Munchmark so what's logged there (foods, water, morning weigh-ins) shows up here.
import { useState } from 'react';
import type { MunchLink } from '../state';
import { connectUrl, newLinkCode, prettyCode } from '../lib/munchmark';

const ago = (iso?: string) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60e3);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString();
};

export function MunchLinkBox({ link, err, onConnect, onDisconnect, onCheck, say }: {
  link: MunchLink | null; err: string; onConnect: (code: string) => void; onDisconnect: () => void; onCheck: () => void; say: (m: string) => void;
}) {
  const [sure, setSure] = useState(false);
  if (!link) {
    return (
      <section className="psec" aria-labelledby="me-munch">
        <h2 className="h" id="me-munch">Munchmark</h2>
        <p className="fine">Log food in Munchmark? Connect it and everything you log there (foods, water and your morning weigh-in) shows up here too, in the right meal. No logging twice.</p>
        <button type="button" className="btn primary" onClick={() => {
          const code = newLinkCode();
          onConnect(code);
          window.open(connectUrl(code), '_blank', 'noopener');
        }}>Connect Munchmark</button>
      </section>
    );
  }
  const code = prettyCode(link.code);
  return (
    <section className="psec" aria-labelledby="me-munch">
      <h2 className="h" id="me-munch">Munchmark</h2>
      <p className="fine" aria-live="polite">
        {err ? `Couldn’t check Munchmark: ${err}` : link.at ? `✓ Connected. Last update from Munchmark ${ago(link.at)}.` : 'Waiting for Munchmark. Tap Connect in Munchmark (or paste the code there), then log something.'}
      </p>
      <p className="fine">Link code: <b className="tnum">{code}</b></p>
      <div className="row2">
        <a className="btn ghost sm" href={connectUrl(link.code)} target="_blank" rel="noopener">Open in Munchmark</a>
        <button type="button" className="btn ghost sm" onClick={() => {
          navigator.clipboard?.writeText(code).then(() => say('Code copied. Paste it in Munchmark → Me → App settings → MatFuel.'), () => say(code));
        }}>Copy code</button>
      </div>
      <p className="fine">Using Munchmark from your home screen on an iPhone? Copy the code and paste it in Munchmark → Me → App settings → MatFuel. Foods from Munchmark are marked “from Munchmark”; edit them there. Removing one here keeps it off this app.</p>
      <div className="row2">
        <button type="button" className="btn ghost sm" onClick={onCheck}>Check now</button>
        {sure
          ? <button type="button" className="btn ghost sm" onClick={() => { setSure(false); onDisconnect(); }}>Yes, disconnect</button>
          : <button type="button" className="btn ghost sm" onClick={() => setSure(true)}>Disconnect</button>}
      </div>
    </section>
  );
}
