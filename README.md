# MatFuel · wrestling meal plan

A phone-first meal planner for the team. Each teammate answers four questions (favorite foods, sweet or savory, goals, weight now / goal / by which weigh-in), and the app plans every day of the season from the team schedule: practice, practice + lift, rest, the three days before each weigh-in, and match day. Every meal shows 3 options in a swipeable carousel with a **New options** button, a tracker adds up calories, protein, carbs, fat, carb timing and water from what was **eaten**, and teammates can save **their own meals** and log any other food.

## The four tabs

A tab bar at the bottom, with a **+** button in the middle that logs food from anywhere.

- **Today:** what kind of day it is (with the next weigh-in and practice time), calories left and protein/carbs/fat eaten so far, and each meal of the day: eaten, planned, or still open. The next meal sits in an **Up next** card with **Ate this**, **Swap** and **Other food**. Water and today's weight are below. The arrows step back up to 7 days (to fill in a day that's gone) and ahead through the season.
- **Meals:** the meal ideas for today or any of the next 6 days, one meal at a time (**Plan it** / **Ate this** on each card), **My meals**, and the **Pantry**.
- **Schedule:** the next weigh-in, the next 7 days (tap one to change just that day), your usual week, and every event. See "Change the schedule" below.
- **Me:** weight (its own page, with the history), weight goal, targets, leniency, water and carb timing, foods, reminders, AI meal ideas, coach sharing, a streak switch, light or dark, the coach portal and Start over.

**Planned is not eaten.** Planning a meal (on Meals) only puts it on Today; it counts toward the day's totals, the streak and the coach's log only once the wrestler taps **Ate this**. The first time someone plans a meal the app says so, and Today repeats it once on the Up next card.

**Log other food** (the + button): pick the meal, then **Find a food** (foods logged lately, the built-in food list, the pantry and your own meals, and, with the team server, any food by name from USDA's lists and Open Food Facts, or scan its barcode), **Type numbers**, or **Describe it** (counted from the built-in list, or by Gemini when AI is on). Choose how much (servings, grams, ounces, or household measures like "1 cup" when USDA has them) and it counts as soon as it's added.

**Streak:** days in a row the wrestler ate at least half their meals (marked eaten or with food logged). It can be hidden in Me.

- Works with no internet using the built-in meals (installable PWA, data stays on the phone in `localStorage`).
- With Gemini turned on (18+, plus the team code if you set one), meals are built around the foods each person typed, and Gemini can count the macros of a meal someone types in.
- Everything from onboarding (weight, goal, date, foods, goals, calories/macros/water, carb split) is editable under **Me**.
- **Weight log:** wrestlers log a weigh-in on any day; the newest one becomes "weight now" and the plan follows it. A small chart shows the last two weeks, and losing faster than 1.5% of body weight a week gets a talk-to-your-coach note.
- **Leniency** (Me, off by default): a few fewer calories on most days pay for one bigger flex day a week. See below.
- **Three reminders each time the app opens:** the team's two (dehydration and performance; enjoy life outside wrestling) and the wrestler's own, which they write or pick from ideas, in the reminder box or in Me.
- **Nutrition details:** every meal card has a dropdown with calories, protein, carbs, fat, fiber, sodium and weight, per ingredient and in total. Fiber and sodium add up in the day's totals.
- **Your brands:** a pantry food with label numbers (scanned, or typed in from the package) replaces the built-in numbers for that food in every meal, so your Greek yogurt counts as your Greek yogurt.
- **Pantry** (optional): list what's at home by scanning barcodes (looked up in USDA's food list, then Open Food Facts), typing, or letting Gemini read a list or photos of the shelves, and choose **Only suggest meals I can make from my pantry**. Wrestlers who skip it just take the plan's ideas to whoever buys the groceries. See below.
- **Coach view** (optional): wrestlers who turn on **Share with my coach** send what they ate to the team server; the coach opens Me → **Open the coach portal** (or `…/#coach`) and types a separate coach code. Without it the portal shows nothing. In the portal's **Team schedule** tab the coach can change events, weigh-in times, the usual practice week and days off for everyone; each wrestler's app picks it up when it opens, and wrestlers' own changes stay on top. With no team server or nothing saved, the app uses `src/data/schedule.ts`. See below.
- No accounts, no analytics. Each phone keeps its own profile; nothing leaves it unless the wrestler turns on AI ideas or coach sharing, searches a food by name, or scans a barcode.

**Safety rules built in:** no dehydration, saunas, sweat suits, laxatives, diuretics, fasting or eating under the plan. A goal faster than 1.5% of body weight per week is flagged, and the plan stretches it to a safe date and tells the wrestler to talk to the coach. The Gemini server refuses answers that mention any of those things.

## Munchmark link (log once)

Teammates who track food in [Munchmark](https://munchmarkai.app) can connect it so they don't log twice: Me → **Munchmark** → **Connect Munchmark**. That makes a random link code and opens Munchmark, which asks before connecting (or copy the code and paste it in Munchmark → Me → MatFuel, e.g. on an iPhone home-screen app).

- After that, Munchmark sends the last 7 days of foods (name, calories, protein, carbs, fat, fiber, sodium), water and the morning weigh-in to the team server a few seconds after each change. MatFuel picks them up when it opens, when it comes back to the front, and every 20 seconds while it's open.
- Each food goes to the meal it fits: breakfast, lunch and dinner to those meals; a snack by the time it was logged (before practice, after practice, evening). Match days use the match-day meals. They're marked “from Munchmark” and count like any logged food (totals, streak, the coach's view). Edit them in Munchmark; one removed in MatFuel stays removed.
- Water from Munchmark replaces what Munchmark sent before (taps in MatFuel add on top). A morning weigh-in becomes that day's weight, and the newest one becomes “weight now”.
- Needs the team server with its D1 database (the same one as the coach view). The server only keeps a hash of the code, deletes a mailbox 30 days after its last update, and munchmarkai.app may use the `/link` routes even if `ALLOWED_ORIGINS` lists only MatFuel's site. **Disconnect** (in either app) deletes it.

## The team schedule decides each day

Nobody picks a day type. The app opens on today and works out the plan from the team's 2026–27 schedule in `src/data/schedule.ts`:

- **Match day** on every event day. Weeknight duals and tris (and a tournament's Friday) weigh in after school, so those days keep a low-fiber breakfast and lunch before the match-day meals. Saturday events and a tournament's later days weigh in in the morning.
- **T–3, T–2, T–1** (low-fiber swap) on the three days before each weigh-in.
- Otherwise the weekly pattern: Sunday rest, Monday and Wednesday practice + lift, the other days practice, plus days off on Dec 25 and Jan 1.
- The Schedule tab shows the next weigh-in, the next 7 days and every event; tapping an event or a day opens it.
- **By which weigh-in?** in onboarding and Me lists the schedule's events (or another date).

When the team's schedule, lift days or days off change, edit `src/data/schedule.ts` (dates are `yyyy-mm-dd`). If an event's weigh-in time isn't the usual one, give it `weighIn: ['morning']` or `['afternoon']`, one per day.

### Change the schedule (each wrestler, on their own phone)

Changes only change that wrestler's plan; the team's schedule stays the same for everyone else.

- **My usual week** (Schedule → Change): practice, practice + lift or rest for each weekday, and practice **start and end times** (the same every day, or per day). With times set, the snack before practice gets a clock time 2–3 hours before it starts, and the one after practice "by" 45 minutes after it ends. **Use the team's usual week** undoes it.
- **Extras:** training on top of practice (a run, a lift, club practice, another sport, or anything typed), on chosen weekdays, with minutes and how hard. On those days the plan adds the calories it burns (a MET estimate: about 4, 6 or 8 METs for easy, medium or hard, less the 1 MET a body burns at rest, times body weight and minutes) and 8 oz of water per 30 minutes, so it doesn't eat into the weight plan. Protein stays the same, extras never take food away, and event days ignore them.
- **Days off:** untick a team day off to practice that day, or add your own.
- **One day:** tap a day in the next 7 days to change only that day (practice, practice + lift or rest, its times, skip its extras).
- **Events:** turn off **I'm wrestling in this** to skip an event (the plan follows the usual week instead: no lead-up days, no match-day meals); change its name, dates, place, first match time and **weigh-in time** for each day (before noon counts as a morning weigh-in); or **+ Add an event** of your own. **Use the team's details again** undoes edits.

## On target: the ranges

- **Carb timing:** anywhere from 60:40 to 70:30 (carbs before practice : after) counts as on target. The slider in Me sets where meals aim, from 60 to 70.
- **Protein:** 10% under to 10% over the goal, except when **coming down big** (5% of body weight or more still to lose): then only about 4 g under the goal, still 10% over.
- **Calories, carbs, fat:** within 10%.

These live in `RANGES` in `src/config.ts`.

## Leniency

Off by default. In Me → Leniency a wrestler picks **Some** (flex day about 30% bigger) or **More** (about 50%) and a usual flex weekday.

- Every other day of the week gives up the same small amount (a sixth of the flex share, e.g. 85 calories at 1,700), so the week adds up to the same calories as the plan. Protein stays the same every day; fat and carbs move.
- No day goes under the calorie floor; if that limits it, Me says so.
- The flex day is never one of the 3 days before a weigh-in or a match day. Match days keep their full calories, so in a match week the flex day moves to the next open day and is smaller. A week that's all weigh-in days has no flex day.
- Turning it on mid-week only counts the days from then on. The wrestler can move the flex day for one week from that day's plan ("Make this my flex day this week").

The logic is in `src/lib/leniency.ts`.

## Pantry

Optional, and off by default: the **Pantry** button at the top of the plan. Nobody has to use it.

- **Scan a barcode:** the phone's camera reads the UPC/EAN code (or the wrestler types the numbers under it), and the team server looks it up in USDA's FoodData Central branded-foods list, and if USDA doesn't have it, in [Open Food Facts](https://world.openfoodfacts.org) (free and open, no key, good for store brands and foods from outside the US), with the label's calories, protein, carbs and fat. Foods neither lists can be added by name. Needs the team server (step 1), not Gemini, so it works for everyone; the camera needs the site on `https://` and camera permission.
- **Type a list:** one per line or with commas. With AI ideas on, Gemini tidies it up and sorts it into shelves; without, it's added as typed.
- **Snap your shelves:** up to 4 photos of the pantry, fridge or freezer; Gemini lists the foods it sees and the wrestler unchecks anything wrong before it's added. Gemini only, so 18+ and the team code.

**Only suggest meals I can make from my pantry** (a checkbox on the Pantry screen):

- Built-in meals: only the ones every food of which is in the pantry (salt, spices and cooking oil are assumed). If none fits a meal, it says so and offers to show ideas with any foods for that meal.
- Gemini ideas: the pantry list goes with the request and Gemini must build each meal from it (every ingredient is checked against the list); it uses the label numbers from scanned foods.
- Off (with a pantry): meals from the pantry come first and get a **From your pantry** tag; everything else still shows.

**Privacy.** The pantry stays on the phone. A scan sends only the barcode number to the team server (and on to USDA and Open Food Facts). With AI ideas on, food names, serving sizes and label numbers go to Gemini with each request; photos go to Gemini to be read and aren't saved. The pantry is never sent to the coach.

The matching of pantry names to the plan's foods is in `src/lib/pantry.ts`; the barcode reader in `src/lib/barcode.ts` (the phone's built-in reader where there is one, else ZXing, loaded only when the scanner opens).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + data checks
npm run build      # production build in dist/
npm run preview    # serve dist/
```

### Try Gemini on your computer

```bash
cp .env.example .env.local
# put your key in .env.local:  GEMINI_API_KEY=...   (get one at aistudio.google.com/apikey)
npm run dev
```

`npm run dev` then runs the same AI server as production at `/ai`. If you set `TEAM_CODE`, the app asks for it; otherwise there's no code. With `COACH_CODE` set too, sharing and `#coach` work locally; logs are kept in memory until the dev server stops. `.env.local` is git-ignored: never commit the key and never put it in a `VITE_` variable (those end up in the public app).

## Put it online

The app is a static site. The Gemini key lives only in a small Cloudflare Worker (`worker/meal-ai.js`), so teammates' phones never see it.

### 1. The AI server (Cloudflare Worker, free plan)

Dashboard way: Cloudflare → Workers & Pages → Create → Worker → paste the contents of `worker/meal-ai.js` → Deploy. Then Settings → Variables and Secrets:

| Name | Type | Value |
| --- | --- | --- |
| `GEMINI_KEY` | Secret | your Gemini API key |
| `TEAM_CODE` | Secret | **optional, and off by default.** Leave it out and wrestlers just use the app with no code. Set one only if strangers start using up your Gemini quota; then wrestlers type it once |
| `ALLOWED_ORIGINS` | Text | your site, e.g. `https://<you>.github.io` |
| `HOURLY_LIMIT` | Text | optional, default 60 per connection per hour |
| `GEMINI_MODEL` | Text | optional, default `gemini-flash-latest` |
| `COACH_CODE` | Secret | optional, for the coach view (see 1b) |
| `FDC_KEY` | Secret | optional, for barcode scans and searching foods by name: a free key from [api.data.gov/signup](https://api.data.gov/signup/) (USDA FoodData Central). Without it the worker uses the shared `DEMO_KEY`, which is shared and allows only a handful of lookups an hour |

Command-line way: `cd worker && npx wrangler deploy`, then `npx wrangler secret put GEMINI_KEY` (and `TEAM_CODE` only if you want a team code).

Open the worker URL in a browser: it should say `"ready": true`.

**After updating the code, deploy the worker again** (paste the new `worker/meal-ai.js`, or `npx wrangler deploy`). Searching foods by name in **Log food** uses the worker's `/search` route (USDA's lists, topped up from Open Food Facts; no team code needed); an older worker answers "not found" and the app says the search needs the updated server. A free `FDC_KEY` (below) keeps searches from hitting the shared demo limit.

### 1b. The coach view (optional)

The same worker keeps the logs of wrestlers who turn on sharing, in a free Cloudflare D1 database.

1. Cloudflare → Storage & Databases → D1 → **Create** a database (any name, e.g. `matfuel-logs`). The worker creates its one table itself.
2. Your worker → Settings → **Bindings** → Add → D1 database → variable name `DB`, pick that database. (Command-line way: uncomment the `[[d1_databases]]` lines in `worker/wrangler.toml` and fill in the id.)
3. Settings → Variables and Secrets → add a Secret `COACH_CODE`: a code only the coach knows. It must be different from `TEAM_CODE`, or the worker refuses it.
4. Open the worker URL: it should say `"sharing": true, "coach": true`.

The coach opens the app's link with `#coach` at the end (e.g. `https://<you>.github.io/<repo>/#coach`), or Me → **Open the coach portal**, and enters the coach code. They see each sharing wrestler's weight now, goal and weigh-in, change over the last week, a weight chart, plan targets, and a day-by-day table of logged calories, protein, water and meals for the last two weeks, plus **Download CSV**. Wrestlers with flags come first:

- losing faster than 1.5% of body weight a week (from logged weigh-ins), or a goal that asks for that;
- logged under 75% of plan calories, or under half their water, on 2 or more of the last 7 days;
- nothing logged in 3 or more days.

Flags are hints from what wrestlers tap in the app, not measurements: a meal only counts when they tap **Ate this** or log the food; planned meals are never sent.

**Privacy.** Sharing is off until a wrestler turns it on in Me, confirms they're 18 or older or a parent or guardian said it's OK, gives a name (and the team code, if you set one). What's sent: name, weigh-ins (last 60 days), goal weight and date, targets, leniency setting, goal labels, and for the last 14 days each day's plan, eaten calories/macros, eaten meal and food names, and water. Not sent: favorite foods, foods to avoid, reminders. Teammates can't see anyone's log (the team code can't open the coach view). Turning sharing off, or **Start over**, deletes the wrestler's log from the database; logs nobody has updated in 180 days are deleted automatically; the coach can remove a name from the list. Most wrestlers are minors and this is weight and food data, so check your school's or district's rules on collecting student health information before using it, and tell parents.

### 2. The app (GitHub Pages)

The finished site is already built into `docs/`, so GitHub has nothing to build.

1. Settings → Pages → Source: **Deploy from a branch**, branch `main`, folder **/docs**.
2. Edit `docs/config.js` and put your worker's URL in it (only the URL, never a key or code):
   `window.MATFUEL_CONFIG = { aiProxy: "https://matfuel-ai.<you>.workers.dev" };`
3. The site is at `https://<you>.github.io/<repo>/`.

Leave `aiProxy` empty and the app still works; it just uses the built-in meals, and foods are typed in or found on the built-in list (no search by name, no barcode scans).

After changing the code, rebuild `docs/` with `npm run build:docs` (keep your `docs/config.js`) and push. `npm run build:single` makes the whole app as one file, `single/index.html`, for hosting anywhere.

Teammates open the link on their phone and use **Add to Home screen**.

## About Gemini and age

Google's Gemini API terms require users to be 18 or older, so the app asks teammates to confirm that before turning AI on. Younger teammates get the full plan with the built-in meals, can save their own meals and count them from the built-in food list. What gets sent when AI is on: food answers, goals, weights, any meal they ask Gemini to count, and their pantry list if they keep one (photos only when they use **Snap your shelves**). No names. Barcode scans don't use Gemini, so younger teammates can scan and type their pantry and use **pantry only** with the built-in meals.

## How the numbers work

- Calories: about 17 per lb to maintain, minus up to 500/day to lose (never faster than the goal date needs), plus up to 300 to gain. Never under 1,500 or 12 per lb.
- Protein 1 g per lb, fat about 21% of calories, carbs the rest. Water: 0.6 oz per lb.
- Carb timing on training days: 70% before practice, 30% after (editable 60–70%; anything in that range counts as on target).
- The defaults (128 lb → 123 lb in 4 weeks) give exactly the original plan: 1,700 kcal, 128 P / 207 C / 40 F, 76 oz water. Other weights scale every meal's portions.

## Project map

- `src/data/plan.json`: foods, meal options and day types (from `SPEC.md`, Appendix A).
- `src/data/schedule.ts`: the team schedule, weekly practice/lift pattern and days off.
- `src/lib/`: `schedule` (which plan each date gets), `teamsched` (the team schedule the coach saved on the team server), `mysched` (each wrestler's own week, practice times, extras, days off and event changes), `dayplan` (one date's targets, meal times, extras, and what was eaten), `logfood` (finding a food and how much of it), `route` (the tabs' links), `leniency` (flex day), `calc` (macros, totals, carb timing, ranges), `profile` (targets from the answers), `scale` (portion scaling), `prefs` (favorites, sweet/savory, foods to avoid), `options` (which cards show, recycling), `parse` (counting a typed meal offline), `ai` (talks to the worker), `weights` (weekly change), `share` + `useShare` (coach sharing), `coach` (the coach view's flags and CSV), `pantry` (pantry items → the plan's foods), `barcode` + `zxing` (reading barcodes), `photo` (shrinking photos for Gemini).
- `src/components/`: `App` (tabs), `Today`, `Meals`, `ScheduleTab`, `Me`, `TabBar`, `LogSheet` (log food), onboarding, carousel, plan settings, own-meal sheet, reminders, weight log, leniency, share box, coach view, pantry, barcode scanner.
- `worker/meal-ai.js`: the team server: Gemini, USDA and Open Food Facts barcode lookups and food search, and shared logs for the coach (also used by `npm run dev`).
