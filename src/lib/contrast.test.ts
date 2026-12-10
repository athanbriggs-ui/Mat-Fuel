// WCAG AA contrast of the design tokens in both themes, read from styles.css itself, so a colour change can't slip below it.
import { describe, expect, it } from 'vitest';

// read from disk: the test runner doesn't load CSS files as text (the app's types leave out Node's, hence the loose import)
const fsName = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fsName)) as { readFileSync: (p: URL, enc: 'utf8') => string };
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const block = (start: string) => { const i = css.indexOf(start); return css.slice(i, css.indexOf('}', i)); };
const tokens = (src: string) => Object.fromEntries([...src.matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]));
const light = tokens(block(':root{'));
const dark = { ...light, ...tokens(block(':root[data-theme="dark"]{')) };

const lum = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [text or mark, background, minimum]: 4.5 for text, 3 for control edges and large/bold UI marks
const PAIRS: [string, string, number][] = [
  ...['bg', 'surface', 'surface-2', 'accent-bg'].flatMap((bg): [string, string, number][] => [['ink', bg, 4.5], ['muted', bg, 4.5]]),
  ['accent', 'bg', 4.5], ['accent', 'surface', 4.5], ['warn', 'bg', 4.5], ['warn', 'surface', 4.5],
  ['protein', 'surface', 4.5], ['carbs', 'surface', 4.5], ['fat', 'surface', 4.5], ['ok', 'surface', 4.5], ['under', 'surface', 4.5], ['over', 'surface', 4.5],
  ['accent-ink', 'accent', 4.5], ['brand-ink', 'brand', 4.5],
  ['pop-ink', 'yellow', 4.5], ['pop-ink', 'paper', 4.5], ['pop-ink', 'orange', 4.5],
  ['edge', 'bg', 3], ['edge', 'surface', 3], ['stroke', 'bg', 3], ['accent', 'surface', 3],
];

describe('colour contrast (WCAG AA)', () => {
  for (const [name, t] of [['light', light], ['dark', dark]] as const) {
    it(`every text and control pair passes in ${name}`, () => {
      const missing = [...new Set(PAIRS.flatMap(([f, b]) => [f, b]))].filter(k => !/^#[0-9A-Fa-f]{6}$/.test(t[k] ?? ''));
      expect(missing).toEqual([]);
      const fails = PAIRS.filter(([f, b, min]) => ratio(t[f], t[b]) < min).map(([f, b, min]) => `${f} on ${b}: ${ratio(t[f], t[b]).toFixed(2)} < ${min}`);
      expect(fails).toEqual([]);
    });
  }
});
