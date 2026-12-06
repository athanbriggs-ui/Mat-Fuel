// Profile: leniency (a few fewer calories most days, one flex day a week with a lot more).
import type { Profile } from '../types';
import type { Targets } from '../lib/profile';
import { LENIENCY, WEEKDAYS, typicalWeek } from '../lib/leniency';
import { fmt } from '../lib/calc';
import { todayIso } from '../lib/schedule';

export function LeniencyField({ value, onChange, t }: { value: Profile['leniency']; onChange: (v: Profile['leniency']) => void; t: Targets }) {
  const wk = typicalWeek(t, value.level);
  return (
    <>
      <p className="fine">Eat a little less on most days so one day a week can be a lot bigger: a family dinner, a birthday, a night out with friends. The week adds up to the same calories as your plan.</p>
      <div className="field">
        <label htmlFor="leniency">Leniency</label>
        <select id="leniency" value={value.level} onChange={e => {
          const level = Number(e.target.value) as 0 | 1 | 2;
          // turned on today: this week's earlier days weren't cut, so they don't count toward the flex day
          onChange({ ...value, level, since: value.level === 0 && level > 0 ? todayIso() : value.since });
        }}>
          {LENIENCY.map(l => <option key={l.level} value={l.level}>{l.label}</option>)}
        </select>
      </div>
      {value.level > 0 && (
        <>
          <div className="field">
            <label htmlFor="flex-day">Usual flex day</label>
            <select id="flex-day" value={value.day} onChange={e => onChange({ ...value, day: Number(e.target.value) })}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </div>
          <p className="mathline tnum">In a week with no matches: most days <b>{fmt(wk.most)}</b> cal · flex day <b>{fmt(wk.flex)}</b> cal</p>
          {wk.limited && <p className="notice warn">Your plan is already close to your floor of {fmt(t.floor)} calories, so the other days can only give up {wk.cut} each and the flex day is smaller than asked.</p>}
          <p className="fine">The flex day is never one of the 3 days before a weigh-in or a match day, so in a match week it moves to the next open day. Match days keep their full calories, so that week’s flex day is smaller. You can move it for one week from that day’s plan. Protein stays the same every day.</p>
        </>
      )}
    </>
  );
}
