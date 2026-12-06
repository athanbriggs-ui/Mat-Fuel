// Pulls Appendix A out of SPEC.md into src/data/plan.json without retyping it.
import { readFileSync, writeFileSync } from 'node:fs';
const spec = readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');
const block = (heading) => {
  const at = spec.indexOf(heading);
  if (at < 0) throw new Error('missing ' + heading);
  const m = spec.slice(at).match(/```json\n([\s\S]*?)\n```/);
  return JSON.parse(m[1]);
};
const plan = { foods: block('### foods'), options: block('### options'), days: block('### days') };
writeFileSync(new URL('../src/data/plan.json', import.meta.url), JSON.stringify(plan, null, 2) + '\n');
console.log(Object.keys(plan.foods).length, 'foods,', Object.keys(plan.options).length, 'options,', plan.days.length, 'days');
