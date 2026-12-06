// Weigh-ins: the change over about a week.
import { addDays, isoDate, parseDate } from './profile';

export const one = (n: number) => +n.toFixed(1);

/**
 * Change over about a week: the newest weigh-in against the one closest to 7 days before it
 * (4 to 14 days back, so a day-to-day swing isn't stretched into a weekly rate).
 */
export function weekChange(weights: Record<string, number>) {
  const days = Object.keys(weights).sort();
  if (days.length < 2) return null;
  const last = days.at(-1)!;
  const aim = isoDate(addDays(parseDate(last)!, -7));
  const earlier = days.filter(d => d <= isoDate(addDays(parseDate(last)!, -4)) && d >= isoDate(addDays(parseDate(last)!, -14)));
  if (!earlier.length) return null;
  const from = earlier.reduce((b, d) => (Math.abs(+parseDate(d)! - +parseDate(aim)!) < Math.abs(+parseDate(b)! - +parseDate(aim)!) ? d : b));
  const span = Math.round((+parseDate(last)! - +parseDate(from)!) / 864e5);
  const lb = one(weights[last] - weights[from]);
  return { from, to: last, span, lb, perWeek: one((lb / span) * 7), pctPerWeek: +(((lb / span) * 7 / weights[from]) * 100).toFixed(1) };
}
