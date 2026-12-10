// Match day: what to drink and eat between weigh-in and the first match, and between matches.
import { useState } from 'react';
import { betweenMatches, clock, refuelFor } from '../lib/refuel';

export function RefuelCard({ weighIn, firstMatch, bare }: { weighIn?: string; firstMatch?: string; bare?: boolean }) {
  const [w, setW] = useState(weighIn ?? '');
  const [f, setF] = useState(firstMatch ?? '');
  const [gap, setGap] = useState('');
  const r = refuelFor(w, f);
  const g = Number(gap) > 0 ? betweenMatches(Number(gap)) : null;
  return (
    <section className={bare ? 'refuel' : 'card refuel'} aria-labelledby={bare ? undefined : 'rf-h'} aria-label={bare ? 'Refuel after weigh-in' : undefined}>
      {!bare && <h2 className="h" id="rf-h">Refuel after weigh-in</h2>}
      <div className="grid2">
        <div className="field"><label htmlFor="rf-w">Weigh-in</label><input id="rf-w" type="time" value={w} onChange={e => setW(e.target.value)} /></div>
        <div className="field"><label htmlFor="rf-f">First match</label><input id="rf-f" type="time" value={f} onChange={e => setF(e.target.value)} /></div>
      </div>
      {!r ? <p className="fine">Put in your weigh-in and first match times to see how much to eat and drink in between.</p> : (
        <>
          <p className="rf-big tnum"><b>{r.carbs} g carbs</b>{r.protein ? <> · <b>{r.protein[0] === r.protein[1] ? r.protein[0] : `${r.protein[0]}–${r.protein[1]}`} g protein</b></> : null}{r.window.fat ? <> · <b>{r.window.fat} fat</b></> : null}
            <span className="sub"> {r.overnight ? 'overnight weigh-in' : `${clock(r.minutes)} to your first match`}</span></p>
          <ol className="rf-steps">
            <li><b>Right off the scale:</b> drink {r.waterOz} oz of water with {r.saltG} g of salt (about ⅙ tsp). Let it settle for about 5 minutes, then start the carbs.</li>
            <li><b>Carbs:</b> about 1 g for every minute until you wrestle{r.overnight ? ' (the overnight plan is 360 g)' : ''}. Mix them: about two-thirds from starch and regular sugar (rice, white bread, rice cakes, honey, syrup) and one-third ({r.fromFruit} g) from fruit (bananas, dates, dried mango, applesauce).</li>
            {r.protein && !r.overnight && <li><b>Protein:</b> 10–20 g an hour, since you have 4 hours or more.</li>}
            {r.window.how && <li>{r.window.how}</li>}
            <li><b>Keep drinking:</b> about {r.waterOz}–32 oz of water with 1 g of salt each hour until you’re rehydrated. Your body can only take in about 32 oz an hour.</li>
            <li>Stay away from high-fat, high-fiber and new foods until you’re done.</li>
          </ol>
          <details className="opt-more">
            <summary>Food ideas: {r.window.title.toLowerCase()} (about {r.window.carbs} g carbs each)</summary>
            <ul className="rf-opts">{r.window.options.map(o => <li key={o}>{o}</li>)}</ul>
            <p className="fine">Scale to your number: {r.carbs} g carbs is about {Math.max(0.5, Math.round((r.carbs / r.window.carbs) * 2) / 2)}× one of these.</p>
          </details>
        </>
      )}
      <div className="field rf-gap">
        <label htmlFor="rf-gap">Between matches: minutes until your next one</label>
        <input id="rf-gap" type="number" inputMode="numeric" min={0} placeholder="e.g. 45" value={gap} onChange={e => setGap(e.target.value)} />
        <span className="hint">{g ? `About ${g.carbs} g carbs${g.protein ? ' plus some protein (4+ hours)' : ', no protein'}, and ${g.waterOz} oz of water with ${g.saltMg} mg of salt for each match you wrestle. Guess short rather than long.`
          : 'After each match, guess how long until the next. Better to guess short than long.'}</span>
      </div>
      <p className="fine">From Wrestling Nutrition’s refuel guide. These amounts are for after weigh-in and add to your plan; they never replace food or water.</p>
    </section>
  );
}
