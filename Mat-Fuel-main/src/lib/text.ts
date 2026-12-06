// The "why" texts in Appendix A quote the 1,700 kcal plan's numbers. Swap in each teammate's own numbers.
import { BASE } from '../config';
import { fmt } from './calc';

export interface TextNumbers { kcal: number; before: number; after: number; split: number; waterOz: number; P: number; matchP: number }

export function personalize(text: string, n: TextNumbers): string {
  let s = text;
  if (Math.round(n.kcal) !== BASE.kcal) s = s.replaceAll('1,700', fmt(n.kcal));
  s = s.replaceAll('~145 g', `~${Math.round(n.before)} g`).replaceAll('~62 g', `~${Math.round(n.after)} g`);
  if (n.split !== BASE.carbSplit) {
    s = s.replaceAll('70:30', `${n.split}:${100 - n.split}`).replace(/\b70%/g, `${n.split}%`).replace(/\b30%/g, `${100 - n.split}%`);
  }
  if (n.waterOz !== BASE.waterOz) s = s.replaceAll('76 oz', `${n.waterOz} oz`);
  s = s.replace('around 110 g instead of 128 g', `around ${Math.round(n.matchP)} g instead of ${Math.round(n.P)} g`);
  return s;
}
