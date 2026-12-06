// Three things every time the app opens. The first two are the team's; the third is the wrestler's own.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Profile } from '../types';

export const TEAM_REMINDERS = [
  'Remember: 5% dehydration can mean a 30% drop in athletic performance. Make weight by eating right, not by drying out.',
  'Your life doesn’t revolve around wrestling. You should be able to enjoy both the sport and your life. Don’t let wrestling get in the way of friends and family.',
];

/** Ideas for the third reminder (the wrestler can write anything). */
export const REMINDER_IDEAS = [
  'Fuel the work, then do the work.',
  'Make weight the healthy way so you can wrestle your best.',
  'One meal at a time. One match at a time.',
  'Hard practice, good food, real sleep.',
  'Your team needs the strongest version of you, not the lightest.',
  'Bad day on the mat? Eat, sleep, come back tomorrow.',
  'Small wins every day add up.',
];

export const ownLines = (text: string) => text.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 30);
export const cleanReminders = (text: string) => ownLines(text).join('\n');

/** The wrestler's own lines: a box to write in plus a menu of ideas to add. */
export function ReminderEditor({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="my-reminders" className="lbl">Your reminders and quotes <span className="hint">(one per line; you’ll see one each time you open the app)</span></label>
      <textarea id="my-reminders" rows={4} maxLength={1500} value={value} onChange={e => onChange(e.target.value)} placeholder="Write anything that helps you" />
      <select aria-label="Add an idea" value="" onChange={e => { const v = e.target.value; if (v) onChange((value.trim() ? `${value.trim()}\n` : '') + v); }}>
        <option value="">Add an idea…</option>
        {REMINDER_IDEAS.map(i => <option key={i} value={i}>{i}</option>)}
      </select>
    </div>
  );
}

export function OpenReminders({ profile, onClose, onSave }: { profile: Profile; onClose: () => void; onSave: (text: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const lines = ownLines(profile.reminders);
  // a different one of their lines each time the app opens
  const pickIndex = useMemo(() => Math.floor(Math.random() * 1000), []);
  const mine = lines.length ? lines[pickIndex % lines.length] : '';
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(profile.reminders);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);

  const save = () => { onSave(cleanReminders(text)); setEditing(false); };
  return (
    <dialog ref={ref} className="sheet greet" aria-labelledby="greet-h" onClose={onClose}>
      <h2 id="greet-h">Before you start</h2>
      <ol className="greet-list">
        <li>{TEAM_REMINDERS[0]}</li>
        <li>{TEAM_REMINDERS[1]}</li>
        <li className="own">
          {!editing ? (
            <>
              {mine ? <span>{mine}</span> : <span className="sub">Your spot: add a quote or reminder that keeps you going.</span>}
              <button type="button" className="linkbtn" onClick={() => { setText(profile.reminders); setEditing(true); }}>
                {lines.length ? 'Edit your reminders' : 'Add your own reminder'}
              </button>
            </>
          ) : (
            <div className="own-edit">
              <ReminderEditor value={text} onChange={setText} />
              <div className="row2">
                <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>
                <button type="button" className="btn primary" onClick={save}>Save</button>
              </div>
            </div>
          )}
        </li>
      </ol>
      <button type="button" className="btn primary wide" onClick={() => ref.current?.close()}>Let’s go</button>
    </dialog>
  );
}
