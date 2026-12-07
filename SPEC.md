# Wrestling Meal Planner — build spec for Claude Code

## 0. How to use this file

1. Make an empty project folder and save this file in it as `SPEC.md`. (Optional: also save `wrestling-planner-prototype.html` next to it; it is a working single-file prototype of everything described here and is the visual/behavior reference.)
2. Open Claude Code in that folder and paste this kickoff prompt:

> Read SPEC.md fully, then build the app it describes. Work through the milestones in section 9 in order. After each milestone, run the tests and the dev server, show me what changed, then continue. Use the data in Appendix A exactly as given (extract it to `src/data/plan.json`, do not retype it). If the prototype file exists, open it in a browser and match its behavior and look. Ask me before adding any feature that is not in this spec.

## 1. What the app is

A mobile-first app that gives one wrestler a day-by-day eating plan. The user picks a **day type** (tab), then for every meal picks **one option from a swipeable carousel of 3–4 options**. A live **macro tracker** shows calories, protein, carbs and fat against the day's target. Training days follow a **70:30 carb timing** rule (about 70% of the day's carbs before practice, 30% after). Every day, meal, option and water amount has a short **"Why"** explanation.

Day types (tabs, in this order): **Practice**, **Practice + lift**, **Break day**, **T–3**, **T–2**, **T–1** (the three days before weigh-in), **Match day**.

The content was built from the public Instagram captions of the account "wrestlingnutrition" (last 30 days) plus the user's own numbers. His comment-gated PDFs were not available, so the foods are examples of his ideas, not his lists. Do not attribute anything to him beyond what the "why" text already says.

## 2. Default user settings (keep in one config object)

| Setting | Value |
|---|---|
| Current weight | 128 lb |
| Goal weight | 122–124 lb |
| Calories | 1,700 |
| Protein / Carbs / Fat | 128 g / 207 g / 40 g |
| Check | 128×4 + 207×4 + 40×9 = 1,700 |
| Base water | 76 fl oz |
| Carb timing (training days) | 70% before practice / 30% after |

v1: values are constants in `src/config.ts` and shown in the page header chips. A Settings screen is a v2 item (section 10).

## 3. Screens and UX rules (match the prototype)

Single page, mobile-first (design at 390 px wide), centered column max width 760 px, works on desktop.

**Page order, top to bottom**
1. Header: title, one-line subtitle, chips for the defaults in section 2.
2. Day tabs: horizontally scrolling pills, 44 px tall, active tab filled with the accent color.
3. "Why this day" card.
4. "Today's totals" card: four progress bars (Calories, Protein, Carbs, Fat) and, on training days, a **carb timing** bar with a marker line at 70% and "Before practice: X g / After: Y g". Includes a **Reset day** link.
5. One card per meal slot (see below).
6. Water card.
7. Tips card.
8. Footer disclaimer (section 6).

**The top part must NOT be sticky.** Header, tabs, why card and totals card all scroll away normally. The only fixed element is the bottom bar.

**Fixed bottom bar:** one row of cells: Cal, P, C, F as `actual / target`, plus a "Split 68/32 goal 70/30" cell on training days. Number color: green within ±10% of target, amber under, red over, neutral when nothing is picked yet. Respect `env(safe-area-inset-bottom)`. Page content needs bottom padding so nothing hides behind it.

**Meal card contents:** title, time text, a "before practice"/"after practice" pill when the slot has a phase, "Target 28P · 45C · 10F" chip (multiply by `mult`), a "Why this meal" line, then the carousel.

**Carousel (key requirement — carousel, not a stacked list):**
- Native horizontal scroller: `overflow-x:auto; scroll-snap-type:x mandatory`, each card `scroll-snap-align:center`, card width about 82% of the viewport (max 360 px) so the next card peeks, 10 px gap, hidden scrollbar.
- Dots under it: one per option, active dot is a wider pill, plus a counter like "2 / 4". Update on scroll.
- Prev/next arrow buttons only on hover-capable screens at 700 px and wider.
- Tapping a card selects it; tapping the selected card deselects it. Selected card: accent border, tinted background, filled check circle.
- **Scroll position must survive re-rendering** (picking an option must not snap the carousel back to the first card). On first load and on tab switch, scroll the carousel so the already-selected card is centered; with no selection, start at the first card.
- Option card contents: name, macro chips (P / C / F / calories), ingredient bullet list, "Why it works".

**Water card:** big counter "42 / 96 oz", progress bar (green when target reached), buttons +8 oz, +16 oz, −8 oz (never below 0), and the day's "Why this amount" text.

**Persistence:** save the selected tab, each day's selections, and each day's water count to `localStorage` (wrap in try/catch; app must work if storage is unavailable). Selections and water are stored **per day type**.

**Look and feel:** system font stack, 16 px base size, 16 px card radius, generous tap targets (≥44 px). Colors as CSS variables with automatic dark mode (`prefers-color-scheme`):

```
light: bg #f6f5f1  card #ffffff  ink #1c1d1f  mute #62666d  line #e3e1da  accent #1f5eff  accent-bg #eaf0ff  ok #2e9d5b  under #d9a31b  over #d9534f
dark:  bg #121316  card #1b1d21  ink #ecedee  mute #9aa0a8  line #2c2f35  accent #6f9bff  accent-bg #1c2740  ok #47c27c  under #e3b53a  over #ef6b67
```

## 4. Data model (TypeScript)

```ts
type FoodId = string; type OptionId = string;

interface Food {            // macros are for `per` units of `unit`
  name: string; plural: string; unit: '' | 'cup' | 'oz' | 'tbsp' | 'tsp';
  per: number; P: number; C: number; F: number;
}
interface Option {
  name: string;
  items: [FoodId, number][];   // [food, quantity in multiples of food.per]
  why: string;
}
interface Slot {
  id: string; label: string; time: string; why: string;
  target: { P: number; C: number; F: number };   // per single occurrence
  mult: number;                                  // 2 = counts twice (between-match snacks)
  phase: 'before' | 'after' | null;              // for the 70:30 carb timing
  options: OptionId[];                           // 3–4 ids
}
interface DayType {
  id: string; tab: string; title: string; why: string;
  water: { targetOz: number; why: string };
  tips: string[]; slots: Slot[];
}
```

## 5. Calculation rules (put in `src/lib/calc.ts` and unit-test them)

- **Option macros:** for each `[foodId, q]`: P += food.P·q, C += food.C·q, F += food.F·q. **Calories = 4P + 4C + 9F.**
- **Day target:** sum over slots of `slot.target × slot.mult`. Calories from the summed macros.
- **Day totals:** sum over slots of the *selected* option's macros × `slot.mult`. Unselected slots count as zero.
- **Carb timing:** carbs from slots with `phase:'before'` vs `'after'`; show percentages of the picked carbs; "ok" when the before-share is within 5 points of 70. Hide the carb timing UI on days with no phased slots.
- **Status color:** ok if |actual − target| ≤ 10% of target; over if above; under if below; neutral if actual is 0.
- **Ingredient text:** amount = food.per × q. Format with fractions (nearest of ¼ ⅓ ½ ⅔ ¾, or whole numbers; e.g. 0.25→"¼", 1.25→"1¼"). Text is `"{amount} {unit} {name}"` when the food has a unit, otherwise `"{amount} {name or plural}"` (singular when amount ≤ 1). Example: `["chicken",0.75]` → "3 oz cooked chicken breast"; `["egg",2]` → "2 large eggs"; `["ewhite",2]` → "½ cup liquid egg whites".
- Round displayed macros and calories to whole numbers.

## 6. Content and safety rules (do not weaken)

- Keep the "no dehydration" message. The app must **not** add or suggest fluid restriction, saunas/sweat suits, laxatives/diuretics, fasting, or calories below the plan. T–3 to T–1 weight change comes from swapping to low-fiber foods, not from dehydrating. The T–3/T–2/T–1 "why" text says a realistic total is about 2–3 lb (an estimate); keep that wording.
- Footer text (verbatim): "Built from the public captions on the wrestlingnutrition Instagram account, plus his Post Weigh-In Refuel guide and A Wrestler’s Guide to Making Weight. His lift split wasn’t available, and most meals here are my examples of the same ideas. Food values are standard approximations (about ±10%). This is not medical advice. If you feel dizzy, weak or sick, eat and drink and tell your coach or a parent."
- Do not put the user's name or any personal details in the app, code, or repo. No analytics, no accounts, no network calls at runtime.

## 7. Tech stack

- Vite + React + TypeScript, plain CSS with the variables above (no UI framework needed).
- No backend. Data from `src/data/plan.json`. State in React + `localStorage`.
- Installable PWA (web manifest, icons, service worker via `vite-plugin-pwa`) so it works offline on an Android phone.
- Vitest for unit tests. Deploy as a static site (GitHub Pages workflow in `.github/workflows`); make the base path configurable.

## 8. Tests and acceptance checks

**Unit tests (calc.ts)**
- Option macros for a few known options, e.g. `b1` = 28 P / 42 C / 11 F / 379 kcal; `mz1` = 50 P / 68 C / 10 F / 559 kcal (round to whole numbers).
- Fraction/ingredient formatting examples in section 5.

**Data checks (run as a test)**
- Every option id referenced by a slot exists; every food id referenced by an option exists.
- Each slot has 3–4 options. Practice, Practice + lift, T–3, T–2, T–1 each have 6 slots; Break day has 5; Match day has 5.
- Day target totals: Practice, Practice + lift, Break, T–3, T–2, T–1 = **128 P / 207 C / 40 F = 1,700 kcal**. Match day = **110 P / 250 C / 29 F = 1,701 kcal** (between-match slot counts ×2).
- On Practice, Practice + lift, T–3, T–2, T–1: 'before' carbs = **145 g**, 'after' carbs = **62 g** (70% / 30%).
- Lint (warn, don't fail): picking the Nth option in every slot should land between 1,500 and 1,850 kcal. Observed in the prototype: Practice/Lift 1,700–1,795; Break 1,593–1,792; T–days 1,647–1,736; Match 1,545–1,756.

**Manual acceptance (use a 390 px viewport)**
1. Each meal shows a swipeable carousel with the next card peeking, dots and a "n / N" counter.
2. Picking an option does not move the carousel or the page scroll position.
3. Scrolling down hides the header, tabs and totals card; only the bottom bar stays.
4. Bottom bar numbers update immediately; colors follow the ±10% rule.
5. On a training day, picking one option per meal near the middle of each carousel gives a carb split near 70/30.
6. Reload keeps selections and water; switching tabs keeps each day's own selections.
7. Works in dark mode; no horizontal page scroll; no console errors.

## 9. Milestones (do in order, pause after each)

1. **Scaffold:** Vite + React + TS, folder structure, config, extract Appendix A to `src/data/plan.json`, types.
2. **Calc + tests:** `calc.ts`, formatting helpers, data-integrity tests passing.
3. **Static UI:** header, tabs, day card, meal cards with the carousel, option cards (no state yet).
4. **State:** selections, totals card, carb timing bar, bottom bar, water counter, reset, localStorage, scroll-position preservation.
5. **Polish:** dark mode, safe areas, tap sizes, footer, accessibility (buttons have labels, `aria-pressed` on option cards, focus styles).
6. **PWA + deploy:** manifest, icons, service worker, GitHub Pages workflow, README with run/build/deploy steps.

## 10. Out of scope for v1 (ideas for v2 — ask before building)

- Settings screen (weight, calories, macros, water, 70:30 ratio) that rescales slot targets; auto-scaling option portions to hit targets.
- "Practice time" setting (morning vs afternoon) that flips which slots count as before/after.
- Weigh-in date picker that auto-selects T–3/T–2/T–1/Match and shows a countdown.
- Weight log with a trend chart; weekly planner; grocery list built from the picked options; import his PDFs when the user gets them.

## Appendix A — Data (use exactly; extract to `src/data/plan.json` as `{foods, options, days}`)

Assumption baked into the 70:30 days: practice is in the afternoon/evening, so breakfast, lunch and the pre-practice snack are 'before' and post-practice, dinner and the evening snack are 'after'.

### foods
```json
{
  "egg": {"name":"large egg","plural":"large eggs","unit":"","per":1,"P":6,"C":0.5,"F":5},
  "ewhite": {"name":"liquid egg whites","plural":"liquid egg whites","unit":"cup","per":0.25,"P":6.5,"C":0.5,"F":0},
  "whey": {"name":"scoop whey protein","plural":"scoops whey protein","unit":"","per":1,"P":25,"C":3,"F":1.5},
  "skim": {"name":"skim milk","plural":"skim milk","unit":"cup","per":1,"P":8,"C":12,"F":0},
  "choc": {"name":"lowfat chocolate milk","plural":"lowfat chocolate milk","unit":"cup","per":1,"P":8,"C":26,"F":2.5},
  "banana": {"name":"medium banana","plural":"medium bananas","unit":"","per":1,"P":1,"C":27,"F":0},
  "berries": {"name":"berries","plural":"berries","unit":"cup","per":0.5,"P":0.5,"C":10,"F":0},
  "pineapple": {"name":"pineapple chunks","plural":"pineapple chunks","unit":"cup","per":0.5,"P":0.5,"C":11,"F":0},
  "honey": {"name":"honey","plural":"honey","unit":"tbsp","per":1,"P":0,"C":17,"F":0},
  "jam": {"name":"jam","plural":"jam","unit":"tbsp","per":1,"P":0,"C":13,"F":0},
  "rice": {"name":"cooked white rice","plural":"cooked white rice","unit":"cup","per":1,"P":4,"C":45,"F":0},
  "bread": {"name":"slice white bread","plural":"slices white bread","unit":"","per":1,"P":2,"C":13,"F":1},
  "bagel": {"name":"plain bagel","plural":"plain bagel","unit":"","per":1,"P":10,"C":50,"F":1.5},
  "muffin": {"name":"English muffin","plural":"English muffins","unit":"","per":1,"P":4,"C":25,"F":1},
  "oats": {"name":"dry rolled oats","plural":"dry rolled oats","unit":"cup","per":0.5,"P":5,"C":27,"F":3},
  "cor": {"name":"dry Cream of Rice","plural":"dry Cream of Rice","unit":"cup","per":0.25,"P":3,"C":35,"F":0},
  "ricecake": {"name":"plain rice cake","plural":"plain rice cakes","unit":"","per":1,"P":0.5,"C":7,"F":0},
  "pretzel": {"name":"pretzels","plural":"pretzels","unit":"oz","per":1,"P":3,"C":23,"F":1},
  "applesauce": {"name":"applesauce pouch","plural":"applesauce pouches","unit":"","per":1,"P":0,"C":20,"F":0},
  "gyog": {"name":"nonfat Greek yogurt","plural":"nonfat Greek yogurt","unit":"cup","per":1,"P":23,"C":8,"F":0},
  "cottage": {"name":"lowfat cottage cheese","plural":"lowfat cottage cheese","unit":"cup","per":0.5,"P":14,"C":5,"F":2},
  "pb": {"name":"peanut butter","plural":"peanut butter","unit":"tbsp","per":1,"P":4,"C":3,"F":8},
  "chicken": {"name":"cooked chicken breast","plural":"cooked chicken breast","unit":"oz","per":4,"P":35,"C":0,"F":4},
  "beef": {"name":"raw 93/7 ground beef","plural":"raw 93/7 ground beef","unit":"oz","per":4,"P":23,"C":0,"F":8},
  "fish": {"name":"cooked white fish (cod/tilapia)","plural":"cooked white fish (cod/tilapia)","unit":"oz","per":4,"P":26,"C":0,"F":2},
  "salmon": {"name":"cooked salmon","plural":"cooked salmon","unit":"oz","per":4,"P":24,"C":0,"F":11},
  "tuna": {"name":"tuna pouch","plural":"tuna pouches","unit":"","per":1,"P":16,"C":0,"F":1},
  "turkey": {"name":"deli turkey","plural":"deli turkey","unit":"oz","per":2,"P":10,"C":1,"F":1},
  "potato": {"name":"medium peeled potato","plural":"medium peeled potatoes","unit":"","per":1,"P":4,"C":37,"F":0},
  "pasta": {"name":"cooked pasta","plural":"cooked pasta","unit":"cup","per":1,"P":8,"C":43,"F":1},
  "marinara": {"name":"marinara","plural":"marinara","unit":"cup","per":0.5,"P":2,"C":10,"F":2},
  "broccoli": {"name":"broccoli","plural":"broccoli","unit":"cup","per":1,"P":3,"C":6,"F":0},
  "gbeans": {"name":"green beans","plural":"green beans","unit":"cup","per":1,"P":2,"C":7,"F":0},
  "oil": {"name":"olive oil","plural":"olive oil","unit":"tsp","per":1,"P":0,"C":0,"F":5},
  "sport": {"name":"sports drink","plural":"sports drink","unit":"oz","per":12,"P":0,"C":21,"F":0}
}
```

### options
```json
{
  "b1": {"name":"Egg scramble, toast & banana","items":[["egg",2],["ewhite",2],["bread",1],["banana",1]],"why":"Eggs plus extra whites give high protein for little fat, so the 40 g fat budget isn't spent at breakfast. Toast and banana are quick carbs for the morning."},
  "b2": {"name":"Protein oats","items":[["oats",1],["whey",1],["banana",0.5],["pb",0.5]],"why":"The fastest option: oats digest slowly for steady energy, whey makes protein effortless, and a little peanut butter adds fat so it holds you until lunch."},
  "b3": {"name":"Greek yogurt bowl","items":[["gyog",1],["oats",1],["berries",1],["pb",1]],"why":"Greek yogurt is the leanest high-protein base. Oats and berries add carbs and fiber; peanut butter makes it filling. No cooking needed."},
  "b4": {"name":"Egg & turkey muffin","items":[["muffin",1],["egg",2],["turkey",1],["ewhite",1],["banana",0.5]],"why":"A portable breakfast sandwich. Deli turkey and whites push protein up without much fat. Good for mornings when you have to leave fast."},
  "p1": {"name":"Half bagel, jam & banana","items":[["bagel",0.5],["jam",0.5],["banana",0.5]],"why":"Almost pure carbs, nearly no fat or fiber, so it digests quickly and leaves your stomach empty by practice. Protein is low on purpose here."},
  "p2": {"name":"Rice cakes, honey & yogurt","items":[["ricecake",2],["honey",1],["gyog",0.33],["banana",0.5]],"why":"Light and crunchy. Honey and banana give fast carbs; a little Greek yogurt adds protein without slowing digestion much."},
  "p3": {"name":"Rice & egg","items":[["rice",1],["egg",1]],"why":"Plain white rice is one of the easiest foods on the stomach. The egg adds a little protein and fat; add soy sauce for salt."},
  "p4": {"name":"Pretzels & applesauce","items":[["pretzel",1],["applesauce",1]],"why":"The no-prep, grab-and-go option for car rides. Salty pretzels plus applesauce are quick carbs with almost no fat. Lowest protein of the four."},
  "t1": {"name":"Recovery shake","items":[["whey",1],["skim",1],["banana",1]],"why":"Liquid recovery is easy when you're not hungry after practice. Whey is fast-digesting protein; milk and banana refill glycogen."},
  "t2": {"name":"Chicken & rice","items":[["chicken",1],["rice",1]],"why":"The classic: lean protein plus fast carbs. Chicken breast is very low in fat, so you keep room in your fat budget."},
  "t3": {"name":"Tuna sandwich-style","items":[["tuna",2],["bread",2],["applesauce",1]],"why":"No cooking, shelf-stable, and high in protein. White bread and applesauce supply quick carbs."},
  "t4": {"name":"Yogurt power bowl","items":[["gyog",1],["banana",1],["honey",0.5],["whey",0.5]],"why":"A cold, fast option if you're nauseous after hard practice. Yogurt plus half a scoop of whey gets protein high; banana and honey refill carbs."},
  "d1": {"name":"Chicken, rice & broccoli","items":[["chicken",1],["rice",1],["broccoli",1],["oil",1]],"why":"The meal-prep staple. Chicken for protein, rice for glycogen, broccoli for vitamins and fiber, a little olive oil to use your fat budget on something healthy."},
  "d2": {"name":"Beef, rice & green beans","items":[["beef",1.25],["rice",1],["gbeans",1]],"why":"Lean beef brings iron and zinc, which matter for athletes. The beef's own fat covers the fat target, so no added oil."},
  "d3": {"name":"Salmon, rice & green beans","items":[["salmon",1.25],["rice",1],["gbeans",1]],"why":"Salmon's fat is the omega-3 kind that helps recovery. It runs a bit high in fat, so keep the rest of the day lean if you pick it."},
  "d4": {"name":"Spaghetti night","items":[["pasta",1],["beef",1],["marinara",1]],"why":"A family-friendly dinner that still hits protein. Pasta is a dense carb source; lean beef and marinara make it a full meal."},
  "e1": {"name":"Yogurt, berries & peanut butter","items":[["gyog",0.75],["berries",1],["pb",1]],"why":"Greek yogurt's casein-heavy protein digests slowly, which is good before bed. Peanut butter adds fat and keeps you full overnight."},
  "e2": {"name":"Cottage cheese & pineapple","items":[["cottage",1.5],["pineapple",1],["pb",0.5]],"why":"Cottage cheese is a slow-digesting protein and very filling. Pineapple adds sweetness and a few carbs."},
  "e3": {"name":"Eggs, turkey & toast","items":[["egg",2],["turkey",1],["bread",1]],"why":"A savory option for nights you don't want sweet. Eggs and turkey bring protein and the fat you have left."},
  "e4": {"name":"Chocolate-milk shake","items":[["choc",1],["whey",0.5],["pb",0.5]],"why":"Feels like a treat while still hitting protein. Chocolate milk is a classic recovery drink; a half scoop of whey tops it off."},
  "lb1": {"name":"Cream of Rice & eggs","items":[["cor",1],["egg",2],["ewhite",2],["honey",0.5]],"why":"Cream of Rice is pure refined rice, close to zero fiber. Eggs and whites add protein with nothing bulky left in your gut."},
  "lb2": {"name":"Eggs, white toast & jam","items":[["egg",2],["ewhite",2],["bread",2],["jam",1]],"why":"White bread and jam are low in fiber. Eggs are protein and are digested almost completely."},
  "lb3": {"name":"Yogurt, banana & egg","items":[["gyog",1],["banana",1],["egg",1],["ricecake",1]],"why":"No whole grains or skins. Greek yogurt and banana are easy to digest; the egg and rice cake add protein and carbs."},
  "ld1": {"name":"Chicken & rice","items":[["chicken",1],["rice",1.25],["oil",1]],"why":"Skip the broccoli: vegetables are high in fiber and water weight. Chicken and white rice leave almost no residue."},
  "ld2": {"name":"Pasta, beef & white bread","items":[["pasta",1],["beef",1.25],["bread",1]],"why":"Refined pasta and white bread are low in fiber. Lean beef supplies protein and the fat you need."},
  "ld3": {"name":"White fish, rice & oil","items":[["fish",1.25],["rice",1.25],["oil",2]],"why":"White fish is very lean, so olive oil supplies your fat. It digests quickly."},
  "ld4": {"name":"Chicken & peeled potato","items":[["chicken",1],["potato",1.5],["oil",1]],"why":"Peeling the potato removes most of its fiber. Chicken and potato are a simple, low-residue meal."},
  "le1": {"name":"Cottage cheese, honey & PB","items":[["cottage",1.5],["honey",1],["pb",0.5]],"why":"No fruit skins or seeds. Cottage cheese is a slow protein; honey gives carbs."},
  "le2": {"name":"Yogurt, honey & PB","items":[["gyog",0.75],["honey",1],["pb",1]],"why":"Greek yogurt and honey are easy on the gut. Peanut butter adds fat."},
  "mw1": {"name":"Banana & rice cakes","items":[["banana",1],["ricecake",2]],"why":"Simple sugars and starches with almost no fat, protein or fiber, so they leave the stomach quickly. Sip electrolyte fluid alongside."},
  "mw2": {"name":"Plain white rice","items":[["rice",1]],"why":"The gentlest food there is. Add a pinch of salt to help you hold the fluid you're drinking."},
  "mw3": {"name":"Pretzels & applesauce","items":[["pretzel",1],["applesauce",1]],"why":"Salt from the pretzels helps with rehydration, and applesauce is easy to digest. Both are easy to carry."},
  "mw4": {"name":"White toast & honey","items":[["bread",2],["honey",1]],"why":"Quick carbs with minimal fiber and fat. Honey adds extra quick-digesting sugar."},
  "mx1": {"name":"Whey, banana & honey","items":[["whey",1],["banana",1],["honey",1]],"why":"A liquid-friendly choice that gets protein in without a heavy meal. Banana and honey top off glycogen."},
  "mx2": {"name":"Eggs, toast & jam","items":[["egg",1],["ewhite",2],["bread",2],["jam",1],["banana",0.5]],"why":"Familiar, bland and easy. Whites keep fat low; toast and jam give quick carbs."},
  "mx3": {"name":"Chicken & rice (small)","items":[["chicken",0.75],["rice",1]],"why":"A small real meal for when you want something savory. Smaller than a normal portion on purpose."},
  "mx4": {"name":"Yogurt, banana & honey","items":[["gyog",1],["banana",1],["honey",1]],"why":"Cold, light and gentle on the stomach, with a good dose of protein."},
  "mb1": {"name":"Banana","items":[["banana",1]],"why":"The simplest between-match snack: fast carbs and potassium, with no protein to slow digestion."},
  "mb2": {"name":"Applesauce & rice cake","items":[["applesauce",1],["ricecake",1]],"why":"Low-fiber fast carbs in a form you can eat in the 5 minutes you have."},
  "mb3": {"name":"Honey on a rice cake","items":[["ricecake",1],["honey",1]],"why":"Honey is quickly absorbed and the rice cake adds a little crunch. Easy to carry in a bag."},
  "mb4": {"name":"Sports drink & rice cake","items":[["sport",1],["ricecake",1]],"why":"Fluid, sugar and electrolytes in one go. Sip slowly rather than gulping."},
  "mz1": {"name":"Chicken, rice & oil","items":[["chicken",1.25],["rice",1.5],["oil",1]],"why":"After the last match you can eat the full meal. Chicken and rice repair and refill; a little oil adds calories and flavor."},
  "mz2": {"name":"Pasta, beef & marinara","items":[["pasta",1.25],["beef",1.5],["marinara",0.5],["bread",1]],"why":"A big, familiar recovery meal. Pasta and bread refill carbs; beef supplies protein and iron."},
  "mz3": {"name":"White fish, rice & oil","items":[["fish",1.5],["rice",1.5],["oil",2]],"why":"A lighter option if your stomach is unsettled after competing. Fish and rice are gentle but still deliver protein and carbs."},
  "mz4": {"name":"Beef, potato & whites","items":[["beef",1.5],["potato",2],["ewhite",2]],"why":"A hearty plate with extra whites to push protein up. Potatoes are a dense carb source."},
  "mev1": {"name":"Yogurt, berries, honey & PB","items":[["gyog",1],["berries",1],["honey",1],["pb",0.5]],"why":"Slow protein and carbs before bed, which helps recovery while you sleep."},
  "mev2": {"name":"Chocolate milk, whey & banana","items":[["choc",1],["whey",1],["banana",0.5]],"why":"A drinkable catch-up if you're tired of chewing. High in protein and carbs."},
  "mev3": {"name":"Cottage cheese, pineapple & toast","items":[["cottage",2],["pineapple",1],["bread",2]],"why":"Slow-digesting protein with easy carbs. Good for a late evening."},
  "mev4": {"name":"Eggs, whites & toast","items":[["egg",2],["ewhite",2],["bread",2],["jam",1]],"why":"A savory/sweet breakfast-for-dinner that's easy to make when you get home late."},
  "l1": {"name":"Chicken, rice & green beans","items":[["chicken",0.75],["rice",1],["gbeans",1],["oil",1]],"why":"A big carb-forward lunch before practice. Rice is the carb engine, chicken keeps protein up, and the oil covers your fat for this meal."},
  "ll1": {"name":"Chicken & rice","items":[["chicken",0.75],["rice",1.25],["oil",1]],"why":"Same idea without the vegetables, since near weigh-in you skip high-fiber foods."},
  "l2": {"name":"Turkey sandwich & banana","items":[["bread",3],["turkey",2],["egg",1],["banana",0.5]],"why":"Easy to pack for school. White bread supplies the carbs, turkey and egg supply protein, and the half banana tops off carbs."},
  "l3": {"name":"Tuna pasta","items":[["pasta",1.25],["tuna",1],["ewhite",1],["oil",1]],"why":"Pasta is a dense carb source, which suits a meal several hours before practice. Tuna and egg whites add protein with little fat."},
  "l4": {"name":"Beef & rice bowl","items":[["rice",1.25],["beef",1],["ewhite",1]],"why":"Rice is the bulk of the carbs; lean beef brings protein and iron; extra whites add protein without fat."},
  "t1b": {"name":"Light recovery shake","items":[["whey",0.75],["skim",1],["banana",0.5]],"why":"After practice the 70:30 plan keeps carbs small, so this is mostly protein for repair with a modest carb top-up."},
  "t2b": {"name":"Greek yogurt & banana","items":[["gyog",1],["banana",0.5],["honey",0.25]],"why":"High protein and a light carb touch. Cold and easy to eat when you're not hungry after practice."},
  "t3b": {"name":"Tuna toast","items":[["tuna",1],["bread",2],["ewhite",1]],"why":"Protein-first and quick. Two slices of toast give the small carb portion this meal calls for."},
  "t4b": {"name":"Small chicken & rice","items":[["chicken",0.75],["rice",0.5]],"why":"A real meal with protein up front and only a little rice, which fits the smaller after-practice carb share."},
  "d1b": {"name":"Chicken, potato & broccoli","items":[["chicken",0.75],["potato",0.5],["broccoli",1],["oil",2]],"why":"Dinner is protein and vegetables led, with a small starch. The oil keeps fat on target."},
  "d2b": {"name":"Beef, rice & green beans","items":[["beef",1],["rice",0.5],["gbeans",1],["oil",1]],"why":"Lean beef carries the protein, with just half a cup of rice to keep carbs in the after-practice budget."},
  "d3b": {"name":"Salmon, rice & broccoli","items":[["salmon",1],["rice",0.5],["broccoli",1]],"why":"Salmon's fats help recovery and cover your fat budget, so no extra oil is needed."},
  "d4b": {"name":"Egg & turkey fried rice","items":[["egg",2],["turkey",1.5],["rice",0.5]],"why":"A quick pan meal. Eggs and turkey supply protein; half a cup of rice keeps carbs small."},
  "ld1b": {"name":"Chicken & peeled potato","items":[["chicken",0.75],["potato",0.75],["oil",2]],"why":"Low-fiber version for weigh-in week: peeled potato in place of vegetables."},
  "ld2b": {"name":"Beef & rice","items":[["beef",1],["rice",0.5],["oil",1]],"why":"Lean beef and a little white rice, with no vegetables this close to weigh-in."},
  "ld3b": {"name":"White fish & rice","items":[["fish",1],["rice",0.5],["oil",2]],"why":"Very lean fish, so olive oil brings the fat up to target. Easy to digest."},
  "e1b": {"name":"Yogurt, berries & PB","items":[["gyog",0.5],["berries",0.5],["pb",0.5]],"why":"A small protein snack. Greek yogurt digests slowly, which suits bedtime."},
  "le1b": {"name":"Yogurt, honey & PB","items":[["gyog",0.5],["honey",0.5],["pb",0.5]],"why":"Low-fiber bedtime snack: no berries or seeds, just yogurt, honey and peanut butter."},
  "e2b": {"name":"Cottage cheese & pineapple","items":[["cottage",0.5],["pineapple",1],["pb",0.5]],"why":"Slow-digesting protein and a bit of fruit. A small portion on purpose."},
  "e3b": {"name":"Boiled egg & banana","items":[["egg",1],["banana",0.5]],"why":"The simplest snack here: an egg for protein and fat, half a banana for carbs."},
  "e4b": {"name":"Milk & peanut butter","items":[["skim",1],["pb",0.5]],"why":"Warm or cold, it's a classic before bed. Protein from milk and fat from peanut butter."}
}
```

### days
```json
[
  {"id":"practice","tab":"Practice","title":"Practice day",
    "why":"Your 70:30 split: about 70% of the day's carbs (~145 g) come before practice and 30% (~62 g) after. Everything else is a variation of this day. 1,700 calories in six feedings; protein is spread across the day (about 20–30 g per feeding). This assumes practice is in the afternoon or evening. If it's in the morning, tell me and I'll flip the timing.",
    "water":{"targetOz":96,"why":"Why 76 oz: that's your normal daily baseline. Muscles and joints need it, and a hydration test at weigh-ins is easiest to pass when you drink consistently, not in a rush. Why extra: you lose sweat during practice, so replace ~20 oz during and after."},
    "tips":["Stretching after practice shows up a lot in his posts, so it's worth a few minutes.","He also posts about sleep and naps for wrestlers. Sleep is when you recover, so protect it."],
    "slots":[
      {"id":"brk","label":"Breakfast","time":"Morning","why":"Starts the day with carbs and protein. Part of the 70% of carbs that go in before practice.","target":{"P":28,"C":45,"F":10},"mult":1,"phase":"before","options":["b1","b2","b3","b4"]},
      {"id":"lun","label":"Lunch","time":"Midday","why":"The biggest carb meal of the day. Carbs eaten hours before practice are stored and ready as fuel when you train.","target":{"P":30,"C":55,"F":8},"mult":1,"phase":"before","options":["l1","l2","l3","l4"]},
      {"id":"pre","label":"Pre-practice snack","time":"2–3 hours before practice","why":"The last top-up before you train. Mostly carbs, low fat and low fiber so it digests in time. His most popular posts are about this window.","target":{"P":8,"C":45,"F":3},"mult":1,"phase":"before","options":["p1","p2","p3","p4"]},
      {"id":"post","label":"Post-practice","time":"Within 30–45 min after","why":"Now the focus flips to protein for repair, with only a small carb share (the 30% side of your split).","target":{"P":24,"C":25,"F":2},"mult":1,"phase":"after","options":["t1b","t2b","t3b","t4b"]},
      {"id":"din","label":"Dinner","time":"Evening","why":"Protein and vegetables lead; carbs stay small. Fat is mostly used here.","target":{"P":28,"C":27,"F":12},"mult":1,"phase":"after","options":["d1b","d2b","d3b","d4b"]},
      {"id":"eve","label":"Evening snack","time":"Before bed","why":"A small slow-protein snack. Carbs are nearly used up by now.","target":{"P":10,"C":10,"F":5},"mult":1,"phase":"after","options":["e1b","e2b","e3b","e4b"]}
    ]},
  {"id":"lift","tab":"Practice + lift","title":"Practice + lift day",
    "why":"Your 70:30 split: about 70% of the day's carbs (~145 g) come before practice and 30% (~62 g) after. Same calories and macros as practice day. The difference is the hardest session, so pick the higher-carb picks at lunch and pre-practice, and don't skip the post-training protein. This assumes practice is in the afternoon or evening. If it's in the morning, tell me and I'll flip the timing.",
    "water":{"targetOz":116,"why":"Why 76 oz base: your normal baseline. Why +40 oz: roughly 20 oz for practice plus 20 oz for the lift. Lifting adds sweat and raises how much fluid you need."},
    "tips":["He posts a 2-day in-season lifting split, but it's behind a comment gate on his page, so it's not included here. Paste it in and I'll slot it in."],
    "slots":[
      {"id":"brk","label":"Breakfast","time":"Morning","why":"Starts the day with carbs and protein. Part of the 70% of carbs that go in before practice.","target":{"P":28,"C":45,"F":10},"mult":1,"phase":"before","options":["b1","b2","b3","b4"]},
      {"id":"lun","label":"Lunch","time":"Midday","why":"The biggest carb meal of the day. Carbs eaten hours before practice are stored and ready as fuel when you train.","target":{"P":30,"C":55,"F":8},"mult":1,"phase":"before","options":["l1","l2","l3","l4"]},
      {"id":"pre","label":"Pre-practice snack","time":"2–3 hours before practice","why":"The last top-up before you train. Mostly carbs, low fat and low fiber so it digests in time. His most popular posts are about this window.","target":{"P":8,"C":45,"F":3},"mult":1,"phase":"before","options":["p1","p2","p3","p4"]},
      {"id":"post","label":"Post-practice","time":"Within 30–45 min after","why":"Now the focus flips to protein for repair, with only a small carb share (the 30% side of your split).","target":{"P":24,"C":25,"F":2},"mult":1,"phase":"after","options":["t1b","t2b","t3b","t4b"]},
      {"id":"din","label":"Dinner","time":"Evening","why":"Protein and vegetables lead; carbs stay small. Fat is mostly used here.","target":{"P":28,"C":27,"F":12},"mult":1,"phase":"after","options":["d1b","d2b","d3b","d4b"]},
      {"id":"eve","label":"Evening snack","time":"Before bed","why":"A small slow-protein snack. Carbs are nearly used up by now.","target":{"P":10,"C":10,"F":5},"mult":1,"phase":"after","options":["e1b","e2b","e3b","e4b"]}
    ]},
  {"id":"break","tab":"Break day","title":"Break (rest) day",
    "why":"Rest day: same calories and protein so recovery keeps going, built from regular meals instead of training-timed ones. Add vegetables, cucumber, broccoli, fruit or clear soup if hunger spikes. They cost almost nothing in calories.",
    "water":{"targetOz":76,"why":"Why 76 oz: your baseline. With no practice you don't need the extra sweat replacement, but keep it steady anyway."},
    "tips":["Rest days are when many wrestlers over- or under-eat. Stick to the numbers.","Use the day for meal prep, sleep and stretching."],
    "slots":[
      {"id":"brk","label":"Breakfast","time":"Morning","why":"Same as a practice morning. Protein first.","target":{"P":28,"C":40,"F":10},"mult":1,"phase":null,"options":["b1","b2","b3","b4"]},
      {"id":"post","label":"Lunch","time":"Midday","why":"A protein-plus-carbs meal. It plays the same role as a post-practice meal.","target":{"P":32,"C":45,"F":5},"mult":1,"phase":null,"options":["t1","t2","t3","t4"]},
      {"id":"pre","label":"Afternoon snack","time":"Mid-afternoon","why":"A small carb snack to prevent the late-day hunger spike that leads to overeating.","target":{"P":8,"C":45,"F":3},"mult":1,"phase":null,"options":["p1","p2","p3","p4"]},
      {"id":"din","label":"Dinner","time":"Evening","why":"Biggest meal of the day.","target":{"P":40,"C":55,"F":12},"mult":1,"phase":null,"options":["d1","d2","d3","d4"]},
      {"id":"eve","label":"Evening snack","time":"Before bed","why":"Slow protein before bed.","target":{"P":20,"C":22,"F":10},"mult":1,"phase":null,"options":["e1","e2","e3","e4"]}
    ]},
  {"id":"t3","tab":"T–3","title":"3 days before weigh-in",
    "why":"Your 70:30 split: about 70% of the day's carbs (~145 g) come before practice and 30% (~62 g) after. Start the low-fiber swap. Same 1,700 calories and macros, same water. The aim is to shrink the food weight in your gut (fiber, undigested food), not to dehydrate. Expect little change on the scale today. Realistic total across the three days: about 2–3 lb (my estimate). His posts claim up to 5 lb; don't plan on more than that.",
    "water":{"targetOz":76,"why":"Why 76 oz and not less: his captions say not to dehydrate, and a hydration test at weigh-ins checks that you're not dehydrated, so cutting fluids is what fails it. Weight changes here come from food, not water."},
    "tips":["Normal practice. Skip salads, beans, whole grains, raw vegetables, and fruit with skins. Keep salt normal; sudden changes in salt shift water weight.","Rule of thumb: if you're 4–5 lb or more over, three days of food swaps won't close it. That needs a longer timeline."],
    "slots":[
      {"id":"brk","label":"Breakfast","time":"Morning","why":"Starts the day with carbs and protein. Part of the 70% of carbs that go in before practice.","target":{"P":28,"C":45,"F":10},"mult":1,"phase":"before","options":["lb1","lb2","lb3"]},
      {"id":"lun","label":"Lunch","time":"Midday","why":"The biggest carb meal of the day. Carbs eaten hours before practice are stored and ready as fuel when you train.","target":{"P":30,"C":55,"F":8},"mult":1,"phase":"before","options":["ll1","l2","l3","l4"]},
      {"id":"pre","label":"Pre-practice snack","time":"2–3 hours before practice","why":"The last top-up before you train. Mostly carbs, low fat and low fiber so it digests in time. His most popular posts are about this window.","target":{"P":8,"C":45,"F":3},"mult":1,"phase":"before","options":["p1","p2","p3","p4"]},
      {"id":"post","label":"Post-practice","time":"Within 30–45 min after","why":"Now the focus flips to protein for repair, with only a small carb share (the 30% side of your split).","target":{"P":24,"C":25,"F":2},"mult":1,"phase":"after","options":["t1b","t2b","t3b","t4b"]},
      {"id":"din","label":"Dinner","time":"Evening","why":"Protein and vegetables lead; carbs stay small. Fat is mostly used here.","target":{"P":28,"C":27,"F":12},"mult":1,"phase":"after","options":["ld1b","ld2b","ld3b","d4b"]},
      {"id":"eve","label":"Evening snack","time":"Before bed","why":"A small slow-protein snack. Carbs are nearly used up by now.","target":{"P":10,"C":10,"F":5},"mult":1,"phase":"after","options":["le1b","e2b","e3b","e4b"]}
    ]},
  {"id":"t2","tab":"T–2","title":"2 days before weigh-in",
    "why":"Your 70:30 split: about 70% of the day's carbs (~145 g) come before practice and 30% (~62 g) after. Keep going. Low-fiber foods only. Your scale weight should start to drift down by about a pound. Realistic total across the three days: about 2–3 lb (my estimate). His posts claim up to 5 lb; don't plan on more than that.",
    "water":{"targetOz":76,"why":"Why 76 oz and not less: his captions say not to dehydrate, and a hydration test at weigh-ins checks that you're not dehydrated, so cutting fluids is what fails it. Weight changes here come from food, not water."},
    "tips":["Normal practice. Same foods as yesterday. The consistency matters more than the specific foods.","Rule of thumb: if you're 4–5 lb or more over, three days of food swaps won't close it. That needs a longer timeline."],
    "slots":[
      {"id":"brk","label":"Breakfast","time":"Morning","why":"Starts the day with carbs and protein. Part of the 70% of carbs that go in before practice.","target":{"P":28,"C":45,"F":10},"mult":1,"phase":"before","options":["lb1","lb2","lb3"]},
      {"id":"lun","label":"Lunch","time":"Midday","why":"The biggest carb meal of the day. Carbs eaten hours before practice are stored and ready as fuel when you train.","target":{"P":30,"C":55,"F":8},"mult":1,"phase":"before","options":["ll1","l2","l3","l4"]},
      {"id":"pre","label":"Pre-practice snack","time":"2–3 hours before practice","why":"The last top-up before you train. Mostly carbs, low fat and low fiber so it digests in time. His most popular posts are about this window.","target":{"P":8,"C":45,"F":3},"mult":1,"phase":"before","options":["p1","p2","p3","p4"]},
      {"id":"post","label":"Post-practice","time":"Within 30–45 min after","why":"Now the focus flips to protein for repair, with only a small carb share (the 30% side of your split).","target":{"P":24,"C":25,"F":2},"mult":1,"phase":"after","options":["t1b","t2b","t3b","t4b"]},
      {"id":"din","label":"Dinner","time":"Evening","why":"Protein and vegetables lead; carbs stay small. Fat is mostly used here.","target":{"P":28,"C":27,"F":12},"mult":1,"phase":"after","options":["ld1b","ld2b","ld3b","d4b"]},
      {"id":"eve","label":"Evening snack","time":"Before bed","why":"A small slow-protein snack. Carbs are nearly used up by now.","target":{"P":10,"C":10,"F":5},"mult":1,"phase":"after","options":["le1b","e2b","e3b","e4b"]}
    ]},
  {"id":"t1","tab":"T–1","title":"Day before weigh-in",
    "why":"Your 70:30 split: about 70% of the day's carbs (~145 g) come before practice and 30% (~62 g) after. The last day. Your gut contents are at their lowest. Keep practice light if your coach allows. Eat your last meal at least 3 hours before bed so food is digested by morning. Realistic total across the three days: about 2–3 lb (my estimate). His posts claim up to 5 lb; don't plan on more than that.",
    "water":{"targetOz":76,"why":"Why 76 oz and not less: his captions say not to dehydrate, and a hydration test at weigh-ins checks that you're not dehydrated, so cutting fluids is what fails it. Weight changes here come from food, not water."},
    "tips":["Weigh in after waking and using the bathroom. Don't chug or restrict water; keep it at your normal 76 oz and stop heavy sipping an hour before bed.","Rule of thumb: if you're 4–5 lb or more over, three days of food swaps won't close it. That needs a longer timeline."],
    "slots":[
      {"id":"brk","label":"Breakfast","time":"Morning","why":"Starts the day with carbs and protein. Part of the 70% of carbs that go in before practice.","target":{"P":28,"C":45,"F":10},"mult":1,"phase":"before","options":["lb1","lb2","lb3"]},
      {"id":"lun","label":"Lunch","time":"Midday","why":"The biggest carb meal of the day. Carbs eaten hours before practice are stored and ready as fuel when you train.","target":{"P":30,"C":55,"F":8},"mult":1,"phase":"before","options":["ll1","l2","l3","l4"]},
      {"id":"pre","label":"Pre-practice snack","time":"2–3 hours before practice","why":"The last top-up before you train. Mostly carbs, low fat and low fiber so it digests in time. His most popular posts are about this window.","target":{"P":8,"C":45,"F":3},"mult":1,"phase":"before","options":["p1","p2","p3","p4"]},
      {"id":"post","label":"Post-practice","time":"Within 30–45 min after","why":"Now the focus flips to protein for repair, with only a small carb share (the 30% side of your split).","target":{"P":24,"C":25,"F":2},"mult":1,"phase":"after","options":["t1b","t2b","t3b","t4b"]},
      {"id":"din","label":"Dinner","time":"Evening","why":"Protein and vegetables lead; carbs stay small. Fat is mostly used here.","target":{"P":28,"C":27,"F":12},"mult":1,"phase":"after","options":["ld1b","ld2b","ld3b","d4b"]},
      {"id":"eve","label":"Evening snack","time":"Before bed","why":"A small slow-protein snack. Carbs are nearly used up by now.","target":{"P":10,"C":10,"F":5},"mult":1,"phase":"after","options":["le1b","e2b","e3b","e4b"]}
    ]},
  {"id":"match","tab":"Match day","title":"Match day",
    "why":"Calories stay at 1,700 but I shifted fat and some protein into carbs, because carbs are fast fuel between matches. Protein ends up around 110 g instead of 128 g. His posts say not to eat protein between matches and to keep the post-weigh-in meal light. Make up the gap the next day.",
    "water":{"targetOz":100,"why":"Why +24 oz over baseline: 16–20 oz of electrolyte drink sipped over the first hour after weigh-in, then small sips between matches. Electrolytes (sodium/potassium) help you hold the fluid you drink."},
    "tips":["Everything here assumes you made weight without dehydrating.","If your stomach feels off, drop back to the first-hour foods (rice, banana, applesauce)."],
    "slots":[
      {"id":"mw","label":"Right after weigh-in","time":"Within 15 minutes","why":"Small, simple, low-fat, low-fiber carbs with electrolyte fluid sipped slowly. He says less is more after weigh-ins; big meals cause bloating.","target":{"P":3,"C":40,"F":1},"mult":1,"phase":null,"options":["mw1","mw2","mw3","mw4"]},
      {"id":"mx","label":"Second refuel","time":"60–90 min after weigh-in","why":"Now add some protein and more carbs, still easy to digest, so glycogen is topped up before match 1.","target":{"P":25,"C":50,"F":6},"mult":1,"phase":null,"options":["mx1","mx2","mx3","mx4"]},
      {"id":"mb","label":"Between matches","time":"1–2 hours between, repeat each gap","why":"Fast carbs only, ~25 g, no protein. He says not to eat protein between matches. Protein digests slower than carbs, which is the usual reasoning. Counted twice in the totals for two gaps.","target":{"P":1,"C":25,"F":0},"mult":2,"phase":null,"options":["mb1","mb2","mb3","mb4"]},
      {"id":"mz","label":"After your last match","time":"Within an hour","why":"Now you can eat a full meal. Big protein and carb meal to start recovery.","target":{"P":50,"C":70,"F":12},"mult":1,"phase":null,"options":["mz1","mz2","mz3","mz4"]},
      {"id":"mev","label":"Evening","time":"Before bed","why":"Catch up on protein and carbs while you sleep.","target":{"P":30,"C":40,"F":10},"mult":1,"phase":null,"options":["mev1","mev2","mev3","mev4"]}
    ]}
]
```
