import { describe, expect, it } from 'vitest';
import { cleanCode, foodsFor, newLinkCode, prettyCode, slotFor, validCode } from './munchmark';

const practice = ['brk|Breakfast', 'lun|Lunch', 'pre|Pre-practice snack', 'post|Post-practice', 'din|Dinner', 'eve|Evening snack'].map(x => ({ id: x.split('|')[0], label: x.split('|')[1] }));
const rest = ['brk|Breakfast', 'post|Lunch', 'pre|Afternoon snack', 'din|Dinner', 'eve|Evening snack'].map(x => ({ id: x.split('|')[0], label: x.split('|')[1] }));
const match = ['mw', 'mx', 'mb', 'mz', 'mev'].map(id => ({ id, label: id }));

describe('Munchmark link', () => {
  it('makes codes that can be typed and read back', () => {
    const c = newLinkCode();
    expect(validCode(c)).toBe(true);
    expect(prettyCode(c)).toMatch(/^\w{5}-\w{5}-\w{5}-\w{5}$/);
    expect(cleanCode(prettyCode(c).toLowerCase())).toBe(c);
    expect(validCode('ABCDEFGHIJKLMNOPQRST')).toBe(false);   // I, L, O aren't used
  });
  it('puts each food in the meal it fits', () => {
    expect(slotFor({ meal: 'breakfast' }, practice)).toBe('brk');
    expect(slotFor({ meal: 'lunch' }, rest)).toBe('post');
    expect(slotFor({ meal: 'dinner' }, practice)).toBe('din');
    expect(slotFor({ meal: 'snack', min: 15 * 60 }, practice)).toBe('pre');
    expect(slotFor({ meal: 'snack', min: 18 * 60 }, practice)).toBe('post');
    expect(slotFor({ meal: 'snack', min: 18 * 60 }, rest)).toBe('pre');
    expect(slotFor({ meal: 'snack', min: 21 * 60 }, practice)).toBe('eve');
    expect(slotFor({ meal: 'breakfast' }, match)).toBe('mw');
    expect(slotFor({ meal: 'snack', min: 13 * 60 }, match)).toBe('mb');
    expect(slotFor({ meal: 'dinner' }, match)).toBe('mz');
  });
  it('turns a day into logged foods, leaving out ones removed here', () => {
    const out = foodsFor({ foods: [
      { id: 'a', name: 'Oatmeal', meal: 'breakfast', kcal: 300, P: 10, C: 50, F: 6 },
      { id: 'b', name: 'Chips', meal: 'snack', min: 22 * 60, kcal: 150, P: 2, C: 15, F: 10 },
    ] }, practice, ['mm:b']);
    expect(out).toEqual({ brk: [{ id: 'mm:a', name: 'Oatmeal', amount: '', src: 'munchmark', P: 10, C: 50, F: 6, kcal: 300 }] });
  });
});
