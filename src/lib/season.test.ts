import { describe, expect, it } from 'vitest';
import { flavorOf, SEASONINGS, seasoningsFor } from './season';
import { reducer, type AppState } from '../state';

const o = (name: string, ...lines: string[]) => ({ name, lines });

describe('seasonings', () => {
  it('picks a flavor family from what is in the meal', () => {
    expect(flavorOf(o('Salmon & rice', '113 g salmon', '158 g rice'))).toBe('fish');
    expect(flavorOf(o('Chicken pasta', '113 g chicken', '140 g pasta'))).toBe('pasta');
    expect(flavorOf(o('Chicken & potato', '113 g chicken breast', '1 potato'))).toBe('meat');
    expect(flavorOf(o('Eggs & toast', '2 large eggs', '1 slice bread'))).toBe('egg');
    expect(flavorOf(o('Shake', '1 scoop whey', '240 ml skim milk'))).toBe('shake');
    expect(flavorOf(o('Oats', '40 g oats', '240 ml skim milk'))).toBe('sweet');
    expect(flavorOf(o('Bagel & jam', '1 bagel', '20 g jam'))).toBe('sweet');
    expect(flavorOf(o('Plain white rice', '160 g cooked white rice'))).toBe('meat');
    expect(flavorOf(o('Banana & rice cakes', '1 banana', '2 plain rice cakes'))).toBe('sweet');
  });
  it('every family has a few choices, with unique ids and no unsafe add-ins', () => {
    for (const list of Object.values(SEASONINGS)) {
      expect(list.length).toBeGreaterThanOrEqual(5);
      expect(new Set(list.map(x => x.id)).size).toBe(list.length);
      for (const x of list) expect(x.mix).not.toMatch(/sugar|butter|oil|syrup|cream|cheese|salt\b/i);
    }
    expect(seasoningsFor(o('Tuna wrap', 'tuna pouch'))).toBe(SEASONINGS.fish);
  });
  it('remembers the choice per meal option, and clears it', () => {
    const s = { season: {} } as unknown as AppState;
    const a = reducer(s, { type: 'season', key: 'k1', id: 'taco' });
    expect(a.season).toEqual({ k1: 'taco' });
    expect(reducer(a, { type: 'season', key: 'k1', id: '' }).season).toEqual({});
  });
});
