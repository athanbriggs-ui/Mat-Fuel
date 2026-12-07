import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { emptyProfile } from './profile';
import { reference, scaleDay } from './scale';
import { defaultKeys, libraryOption, recycleLibrary, shownKeys } from './options';

const REF = reference(plan);
const d = plan.days[0];
const slots = scaleDay(d, { P: 128, C: 207, F: 40, split: 70 }, REF);
const brk = slots.find(s => s.id === 'brk')!;
const p = { ...emptyProfile(), weight: 128, goalWeight: 123, goalDate: '2027-01-02' };

describe('shown options', () => {
  it('shows three to start', () => expect(defaultKeys(d.id, brk, p, plan)).toHaveLength(3));
  it('keeps a picked card that is not in the list', () => {
    expect(shownKeys(['lib:b2', 'lib:b3'], 'lib:b1', d.id, brk, p, plan, {})[0]).toBe('lib:b1');
  });
  it('drops cards whose AI option is gone', () => {
    expect(shownKeys(['ai:x', 'lib:b2'], undefined, d.id, brk, p, plan, {})).toEqual(['lib:b2']);
  });
  it('builds the card text from the data', () => {
    const o = libraryOption('b1', brk, plan)!;
    expect(o.lines).toEqual(['2 large eggs (100 g)', '120 g (4.2 oz) liquid egg whites', '1 slice white bread (30 g)', '1 medium banana (120 g)']);
    expect(o.grams).toBe(100 + 120 + 30 + 120);
    expect(Math.round(o.macros.kcal)).toBe(379);
  });
});

describe('recycle without AI', () => {
  it('brings new cards and keeps the pick first', () => {
    const cur = defaultKeys(d.id, brk, p, plan);
    const r = recycleLibrary(d.id, brk, p, plan, cur, cur[1], 0);
    expect(r.keys[0]).toBe(cur[1]);
    expect(r.keys).toHaveLength(3);
    expect(r.keys.slice(1).every(k => !cur.includes(k))).toBe(true);
    expect(r.exhausted).toBe(false);
  });
  it('says so when the library has nothing new', () => {
    const t3 = scaleDay(plan.days.find(x => x.id === 't3')!, { P: 128, C: 207, F: 40, split: 70 }, REF).find(s => s.id === 'brk')!;
    const cur = defaultKeys('t3', t3, p, plan);
    expect(recycleLibrary('t3', t3, p, plan, cur, undefined, 0).exhausted).toBe(true);
  });
});
