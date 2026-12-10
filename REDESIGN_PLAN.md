# MatFuel UX redesign: audit and phased plan (Dec 10, 2026)

Source: *MatFuel UX Redesign Recommendations* (12 pages) and *MatFuel-screens* (21 screens, light and dark).
Rule that outranks everything here: `CLAUDE.md`. SPEC.md stays the fallback. Nothing below changes the math, the
Appendix A meals, the safety rules or `src/lib/spec-fallback.test.ts`. This is layout and interaction work only.

## Owner decisions (Dec 10)
| Question | Decision |
|---|---|
| Bottom bar | **Add a Food tab:** Today · Food · Meals · **+** · Schedule · Me (replaces Dec 7's four tabs) |
| Visual style | **Calm it, keep the character:** logo, green, yellow and Archivo stay. One body font for numbers (no Shantell). Outline and offset shadow only on primary buttons and the main fuel card; thin borders elsewhere. |
| "Ate this" | **One line, ingredients viewable:** a planned meal counts as one diary line (SPEC numbers stay exact). An *Edit* action splits it into ingredient entries only when the wrestler wants to change something. |
| Weight on Today | **Remove it.** Weight lives only in Me › Weight. |

Still standing from Dec 7: planned ≠ eaten, streaks on, no meal-time notifications, coach portal in-app behind
the coach code, editable personal schedule (usual week, one-off changes, extras, events).

## P0 audit: what exists now

| Area | Status | Where | Notes |
|---|---|---|---|
| Routing | Working | `src/lib/route.ts`, `App.tsx` | Hash routes: `#today`, `#meals[/mine\|/pantry]`, `#schedule[/week\|/event/:id]`, `#me[/weight\|/plan/:focus]`, `#coach` |
| Tab bar + FAB | Working | `TabBar.tsx` | 4 tabs, + opens `LogSheet` from every tab ✓ |
| Planned vs eaten | Working | `state.ts` (`sel` / `ate`), `dayplan.ts eaten()` | Planned never counts until *Ate this* ✓. One-time tip ✓ |
| Food search | Partly working | `LogSheet.tsx`, `worker/meal-ai.js /search` | USDA and Open Food Facts code is in the repo; the **deployed worker is older and answers 404** until redeployed |
| Barcode | Working (needs server) | `Scanner.tsx`, worker | |
| Recent foods | Working | `state.recent` (40), `localFoods()` | Shown only when the search box is empty; keeps the last serving ✓ |
| Favorites (foods) | **Missing** | none | `profile.favorites` is free text for meal *ideas*, not a list of foods to log |
| Saved meals in logger | Partial | `localFoods()` | Found only by typing their name; not listed up front |
| Diary edit | **Partial** | `unlogFood` only | Can remove. No edit amount, move meal, or repeat |
| Diary view | Partial | Today's meal rows | No separate diary; entries appear under each slot on Today |
| Ate this → ingredients | Not split | `eaten()` | Counts the option's macros as one unit (kept, per decision) |
| Nutrition totals | Working | `eaten()`, tests | 288 tests pass |
| Water | Working | `WaterCard` | +8 / +16 / −8 oz |
| Meals: Ideas | Working, crowded | `Meals.tsx`, `Carousel.tsx` | Date chips + slot chips + Prev/Next + "new ideas for every meal": overlapping controls |
| My meals | Working | `Meals.tsx MyMeals`, `CustomMeal.tsx` | Empty state is thin. Custom meal takes free text + optional macros |
| Pantry | Working | `Pantry.tsx` | Categories ✓, scan ✓, typed ✓. **No "out of stock" mark** |
| Schedule | Working | `ScheduleTab.tsx`, `mysched.ts` | Next event, 7 days, usual week, events, extras, days off ✓. Personal edits never touch the team list ✓ |
| Me hub | **Problem** | `Me.tsx` → `ProfileView.tsx` | Every row links to `#me/plan/<section>`, which opens the **whole** settings form scrolled to it |
| Weight | Working | `WeightLog.tsx`, Me › Weight | Also a row on Today (to remove) |
| Coach view | Working, bare | `Coach.tsx` | Empty state doesn't explain what is shared, or how |
| Onboarding | Working | `Onboarding.tsx` | 4 steps + plan. Step 1 is free typing |
| Theme | Working | `styles.css` tokens | Light/dark tokens exist; Shantell numbers, wobbly radii, heavy outlines everywhere (fixed in Phase 6) |
| Reminders on open | Working | `Reminders.tsx` | Modal every app open |

Risks: `App.tsx` holds most state wiring (371 lines). Changing the routes must keep old hashes working (bookmarks,
`#coach`). Saved data (`localStorage`, `v: 1`) must load unchanged: every new field needs a default in `restore()`.

## Phased plan
Each phase ends green: `npx vitest run`, `npx tsc -b`, `npm run build:docs`, plus light/dark screenshots at
390×844, 360×740 and 430×932.

### Phase 1: Today (P1) — done Dec 10 (commit e8c067e)
- Order: compact header (date nav + **one** context chip, e.g. Practice day / Match day / T–1) → fuel card
  (calories left, P/C/F bars) → meals today (Planned / Eaten / Not logged, each with a text label and an icon, not
  just color) → water → one schedule cue (next practice or weigh-in, links to Schedule) → collapsed *More*
  (fiber/sodium, carbs-before-practice, why this day, the salt-cut note, reset day, the source footer).
- Refuel card on match days: collapsed to a one-line "Refuel after weigh-in" that opens; never above the fuel card.
- Remove the weight row. Fiber and sodium move into *All the numbers*, except the lead-up low-fiber line (a
  safety rule; stays as one short line on T–3/T–2/T–1).
- Files: `Today.tsx`, `PlanParts.tsx`, `Refuel.tsx`, `styles.css`.

### Phase 2: Food tab, logger and diary (P1) — done Dec 10
- New route `#food` and a 5th tab. Food = **Log food** button, search + barcode, then tabs **Recent · Favorites
  · My meals**, then **today's diary** grouped by meal.
- The **+** opens the same logger as a sheet from every tab (unchanged behavior, new contents): Recent,
  Favorites and My meals listed before any typing.
- Add `favorites: LoggedFood[]` to state (star a food in Recent or the diary). New field defaults to `[]`.
- Diary row actions: **edit amount**, **move to another meal**, **log again**, **remove** (confirm). New actions
  `editFood`, `moveFood`; `logFood` reused for repeat.
- "Ate this" meal line: shows its ingredients; **Edit** converts it into ingredient `LoggedFood` entries
  (`src: 'food'`) and clears `ate` for that slot, so totals stay the same until the wrestler changes something.
- Tests: totals after add / edit / move / remove; planned meal never counts; convert keeps totals.
- Server: search needs the worker redeployed (owner action, see README). Until then the logger says so and still
  offers Recent, Favorites, My meals, the built-in list, typed numbers and describe-it.

### Phase 3: Meals and navigation (P2) — done Dec 10
- Meals keeps **Ideas · My meals · Pantry**. Ideas: one day picker (sheet, not a chip row) and one meal picker;
  remove Previous/Next buttons; 3 cards then "More ideas". Cards: name, calories, P/C/F, weight; ingredients,
  seasoning and why behind *Details*; actions **Plan it · Ate this · Save**.
- My meals: better empty state; list with Plan / Log / Edit / Delete.
- Pantry: add **out of stock** toggle (out-of-stock items don't count for pantry matching); quantity stays optional.

### Phase 4: Me as a hub (P2) — done Dec 10
- Split `ProfileView` into sub-pages under `#me/<page>`: My goals (weight goal, goals) · Nutrition targets ·
  Weight · Practice & hydration (water, carb split, salt cut) · Food preferences · Reminders · AI meal ideas ·
  Team & privacy (share with coach, Munchmark, coach portal) · Appearance · Start over.
- Keep `#me/plan/<focus>` links working by redirecting to the new pages.
- Each page keeps "saves as you go".

### Phase 5: Schedule, coach, onboarding (P3) — done Dec 10
- Schedule: next-event card, 7 days, usual week summary + Change, events list collapsed after the first few.
- Event form: show weigh-in fields only for weigh-in events; "more options" for the rest.
- Coach view: explain what a coach sees (weigh-ins, goal, meals and water of wrestlers who turned sharing on),
  what they never see (pantry, other wrestlers' data), and how a wrestler turns sharing on and off.
- Onboarding: favorite foods as tap-to-add chips plus "type your own"; label optional steps; keep the 4 steps
  and the too-fast warning.
- Reminders modal: once a day instead of every open (still shows the two team reminders).

### Phase 6: Design system pass (P4) — done Dec 10
Built as shared CSS tokens and classes (`.card`, `.btn` primary / default / ghost / danger with a clear disabled state,
`.seg`, `.chip`, `.field`) used by every screen, plus `src/lib/contrast.test.ts`. The screens were not rewritten into
new React components; that can follow screen by screen if wanted.

Original plan:
- Tokens: spacing scale (4/8/12/16/24/32), radii (card 16, control 12, chip 999), one border weight, one shadow
  for primary actions only. Numbers in Figtree with `tabular-nums`; Archivo for headings.
- Shared components: `Card`, `Button` (primary / secondary / tertiary / destructive, clear disabled), `Progress`,
  `SectionHead`, `Field`, `EmptyState`, `Sheet`. Red only for warnings and destructive actions.
- Contrast check of every token pair in both themes (WCAG AA).

## Acceptance checks (from the analysis, section 17)
Today readable without scrolling past secondary info · + opens the logger from every tab · a recent food is logged
in ≤3 taps · diary entries can be edited, moved, repeated, removed · totals update on add/edit/remove · generated
meals are optional · planning never raises totals · pantry items can be marked unavailable · team schedule and
personal changes never overwrite each other · personal data private by default · consistent visuals in both
themes · existing data and SPEC.md fallback intact.
