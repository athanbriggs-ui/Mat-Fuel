# MatFuel — rules for anyone (or any AI session) changing this repo

## SPEC.md is the fallback. Always.

`SPEC.md` (the math in sections 2–8 and the plan in Appendix A) is the core algorithm. When nothing else applies
(no custom numbers, no AI, no pantry labels, no schedule, no Munchmark, nothing logged), the app must give exactly
SPEC.md's plan: 1,700 kcal, 128 P / 207 C / 40 F, the Appendix A meals at their listed amounts, 70:30 carbs
before/after practice. Every other feature (tabs, AI ideas, pantry brands, weights in g/oz, seasonings, fiber/sodium
details, light-on-the-scale meals, reminders, coach view) only makes the plan easier to use. None may replace it or
break it, and whenever one of them fails or is turned off, the app falls back to SPEC.md.

- Protein and fat are tied to body weight (SPEC.md: 128 g protein and 40 g fat at 128 lb = 1 g and ~0.31 g per lb).
  Calories can be shifted, and the calories decide the carbs (whatever is left). A user may type their own protein or
  fat grams. Carb timing is SPEC.md's 70:30 percentage, adjustable with the slider.
- `src/lib/spec-fallback.test.ts` reads SPEC.md itself and checks the app against it. Do not weaken or delete it to
  make a change pass: fix the change.
- Only change SPEC.md's numbers or Appendix A when the user asks for that change, and update SPEC.md with it.
- The one user-requested change so far: on T–1 (the day before weigh-ins) the slots use the light-on-the-scale options
  (`wb*`, `wl*`, `wp*`, `wq*`, `wd*`, `we*`) with the same targets, in place of SPEC.md's lb/ll options.
- Also applied from Wrestling Nutrition's two PDFs (the user supplied them): under 5 g fiber a day on T–3, T–2, T–1
  (`LEAD_UP_FIBER`; T–1 options rebuilt from the guide's low-fiber food list), the post-weigh-in refuel card
  (`src/lib/refuel.ts`: water + salt first, 1 g carbs a minute, protein only for 4+ hour waits), and the protein/fat
  ranges as hints, and the guide's OPTIONAL salt cut (25/50/75% less than ~2,300 mg on T–2, T–1 and before an
  after-school weigh-in): off by default, only when the user turns it on in My plan (`saltCut`, `saltLimit`). Not
  applied: potassium pills.

## Other standing rules
- No personal details, no analytics, no accounts. Secrets live in Cloudflare, never in the repo or chat.
- Safety: no dehydration, fluid restriction, saunas, sweat suits, laxatives, diuretics, fasting or calories below the
  plan. Salt stays normal unless the wrestler opted into the optional salt cut above; never suggest it otherwise.
  "Light on the scale" means less food weight, never fewer calories or less water. Water is never cut.
- Gemini needs the 18+ gate. Coach data is opt-in; the pantry is never sent to the coach.
- Build the site with `npm run build:docs` (keeps `docs/config.js`). Run `npx vitest run` and `npx tsc -b` first.
