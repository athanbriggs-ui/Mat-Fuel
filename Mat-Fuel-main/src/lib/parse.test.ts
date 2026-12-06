import { describe, expect, it } from 'vitest';
import { plan } from '../data/plan';
import { countMeal, mealLines, parseLine, readAmount } from './parse';

const f = plan.foods;

describe('amounts', () => {
  it.each([
    ['2 eggs', 2], ['1 1/2 cup rice', 1.5], ['1/2 banana', 0.5], ['1½ cups rice', 1.5], ['½ cup oats', 0.5], ['0.75 cup rice', 0.75], ['a banana', 1], ['an egg', 1],
  ])('%s', (line, n) => expect(readAmount(line).amount).toBeCloseTo(n));
  it('no amount', () => expect(readAmount('chicken').amount).toBeNull());
});

describe('lines', () => {
  it('splits on new lines, commas, plus, and, with', () =>
    expect(mealLines('2 eggs, 1 cup rice\nbanana + honey and toast with jam')).toEqual(['2 eggs', '1 cup rice', 'banana', 'honey', 'toast', 'jam']));
  it('knows foods by common names', () => {
    expect(parseLine('2 scrambled eggs', f).food).toBe('egg');
    expect(parseLine('3 egg whites', f).food).toBe('ewhite');
    expect(parseLine('1 cup cream of rice', f).food).toBe('cor');
    expect(parseLine('1 cup rice', f).food).toBe('rice');
    expect(parseLine('2 tbsp peanut butter', f).food).toBe('pb');
    expect(parseLine('8 oz steak', f).food).toBe('beef');
    expect(parseLine('a slice of pizza', f).food).toBeUndefined();
  });
  it('converts units to the food list’s serving', () => {
    const rice = parseLine('2 cups rice', f);
    expect(rice.q! * f.rice.per).toBeCloseTo(2);
    const lb = parseLine('1 lb chicken', f);
    expect(lb.q! * f.chicken.per).toBeCloseTo(16);
    const tsp = parseLine('3 tsp honey', f);   // = 1 tbsp
    expect(tsp.q! * f.honey.per).toBeCloseTo(f.honey.unit === 'tbsp' ? 1 : 3);
  });
  it('counts pieces sensibly', () => {
    expect(parseLine('3 egg whites', f).q! * f.ewhite.per).toBeCloseTo(0.375);
    expect(parseLine('2 chicken breasts', f).q! * f.chicken.per).toBeCloseTo(12);
    expect(parseLine('chicken', f).q).toBe(1);
  });
  it('can’t count an impossible unit', () => expect(parseLine('1 cup eggs', f).food).toBeUndefined());
});

describe('a whole meal', () => {
  it('adds up what it knows and lists the rest', () => {
    const c = countMeal('2 eggs\n1 slice toast\nhot sauce', f);
    expect(c.unknown).toEqual(['hot sauce']);
    expect(c.P).toBeCloseTo(2 * f.egg.P / f.egg.per + f.bread.P / f.bread.per, 1);
    expect(c.lines).toHaveLength(3);
  });
});
