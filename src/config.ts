// Defaults from SPEC.md section 2, and app-wide settings. Teammates change their own numbers in Profile.

export const APP_NAME = 'MatFuel';
export const APP_TAGLINE = 'Wrestling meal plan';

/** The plan in Appendix A was built for these numbers. Slot targets scale from them to each teammate's targets. */
export const BASE = {
  weight: 128,
  goalWeight: { low: 122, high: 124 },
  kcal: 1700,
  P: 128, C: 207, F: 40,
  waterOz: 76,
  carbSplit: 70,          // % before practice / rest after
} as const;

/** How targets are worked out from a teammate's weight (lib/profile.ts). */
export const RULES = {
  maintenancePerLb: 17,   // in-season wrestler, rough estimate (calories per lb of body weight)
  // Protein and fat follow body weight (SPEC.md: 128 g protein and 40 g fat at 128 lb); carbs fill the calories.
  proteinPerLb: 1,          // g protein per lb of current weight
  fatPerLb: 40 / 128,       // g fat per lb of current weight (≈0.31)
  waterPerLb: 0.6,        // oz per lb, rounded down to 4 oz steps (76 oz at 128 lb)
  maxDeficit: 500,        // kcal/day: about 1 lb a week, never faster
  maxSurplus: 300,        // kcal/day when gaining
  kcalFloor: 1500,        // the plan never goes under this
  kcalFloorPerLb: 12,     // …or under 12 kcal per lb, whichever is higher
  safeLossPct: 1.5,       // % body weight a week: the high-school weight-management limit
} as const;

/** A Wrestler's Guide to Making Weight (Wrestling Nutrition): under 5 g of fiber a day for the 72 hours before weigh-in. */
export const LEAD_UP_DAYS = ['t3', 't2', 't1', 'dual'];
export const LEAD_UP_FIBER = 5;
/** The same guide, optional: lower salt 25–75% at 48 and 24 hours before weigh-in. Off unless the wrestler turns it on.
 *  Measured against a normal day of about 2,300 mg of sodium. Water is never cut. */
export const SALT_CUT = { normalMg: 2300, choices: [25, 50, 75], days: ['t2', 't1', 'dual'] } as const;
export const saltLimit = (dayId: string, cut?: number) =>
  cut && (SALT_CUT.choices as readonly number[]).includes(cut) && (SALT_CUT.days as readonly string[]).includes(dayId)
    ? Math.round((SALT_CUT.normalMg * (100 - cut)) / 100 / 50) * 50 : null;
/** Low-sodium sauces and seasonings from the guide. */
export const LOW_SODIUM = {
  sauces: 'Kikkoman Less Sodium Soy Sauce, Heinz No Salt Added Ketchup, Robie’s Hickory Barbecue Sauce, Hunt’s No Salt Added Tomato Sauce, Gold’s Low Sodium Spicy Mustard, Frank’s RedHot',
  seasonings: 'Dash blends (Original, Table, Lemon Pepper, Extra Spicy), Dan-O’s (Original, Chipotle, Spicy, Cajun), Trader Joe’s 21 Seasoning Salute, McCormick Garlic and Herb, pepper',
};

/** The same guide's daily ranges, g per lb of body weight (shown as a hint next to numbers you type). */
export const MACRO_RANGES = { protein: [0.7, 1], fat: [0.3, 0.5], carbs: [2, 5] } as const;

/** What counts as on target in the tracker. */
export const RANGES = {
  carbsBefore: { low: 60, high: 70 },   // % of carbs before practice: anywhere from 60:40 to 70:30
  protein: 0.10,                        // protein: 10% under to 10% over the goal…
  proteinBigCutUnder: 4,                // …but only about 4 g under it when coming down big
  bigCutPct: 5,                         // "coming down big": 5% of body weight or more still to lose
  other: 0.10,                          // calories, carbs and fat: ±10%
} as const;

/** Options shown per meal at once; the recycle button swaps in new ones. */
export const OPTIONS_SHOWN = 3;

/**
 * The team's AI server (worker/meal-ai.js on Cloudflare). It holds the Gemini key so it is never in the app.
 * Set VITE_AI_PROXY at build time. Empty turns AI ideas off: everyone gets the built-in meal library.
 * `npm run dev` with GEMINI_API_KEY in .env.local points it at the local dev server instead.
 */
// A build-time VITE_AI_PROXY wins; otherwise the editable config.js next to index.html (so a site uploaded
// already built can be pointed at the team server by editing one line, with no rebuild).
const runtime = (typeof window !== 'undefined' && (window as unknown as { MATFUEL_CONFIG?: { aiProxy?: string } }).MATFUEL_CONFIG?.aiProxy) || '';
export const AI_PROXY: string = (import.meta.env.VITE_AI_PROXY || runtime || '').trim().replace(/\/+$/, '');

export const FOOTER =
  "Built from the public captions on the wrestlingnutrition Instagram account, plus his Post Weigh-In Refuel guide and A Wrestler’s Guide to Making Weight. His lift split wasn’t available, and most meals here are my examples of the same ideas. Food values are standard approximations (about ±10%). This is not medical advice. If you feel dizzy, weak or sick, eat and drink and tell your coach or a parent.";
