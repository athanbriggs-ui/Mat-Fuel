// Refueling after weigh-in, from Wrestling Nutrition's "Post Weigh-In Refuel" and "A Wrestler's Guide to Making Weight".
// Water and salt first, then carbs: about 1 g of carbs for every minute until the first match (2:1 regular sugar/starch
// to fruit sugar), protein only when the wait is 4 hours or more. This only adds food and water; it never takes any away.

export interface RefuelWindow {
  id: 'w1' | 'w2' | 'w3' | 'w4';
  title: string;
  example: string;        // the guide's worked example
  carbs: number;          // the example's carb target, g
  options: string[];      // the guide's food options for this window
  protein?: string;
  fat?: string;
  how?: string;
}

export const WINDOWS: Record<RefuelWindow['id'], RefuelWindow> = {
  w1: { id: 'w1', title: 'Under 2 hours', example: 'Weigh in 7:00, first match 8:00', carbs: 60, options: [
    '2 bananas', '2 rice cakes with 2 tbsp jam + 1 banana', '2 slices white bread with 2 tbsp maple syrup',
    '2 Medjool dates + 3 rice cakes', '8 pieces dried mango + 2 rice cakes'] },
  w2: { id: 'w2', title: '2–3 hours', example: 'Weigh in 7:00, first match 9:00', carbs: 120, options: [
    '2 bananas + 1 cup cooked white rice with 4 tsp honey', '2 slices white bread with 3 tbsp jam + 2 bananas',
    '1 cup quick oats (dry) with 2 tbsp maple syrup + 2 Medjool dates', '3 rice cakes with 2 tbsp honey + 12 pieces dried mango',
    '1 cup cooked white rice + 2 Medjool dates + 2 applesauce pouches'] },
  w3: { id: 'w3', title: '4–6 hours', example: 'Weigh in 7:00, first match 11:00', carbs: 240, protein: '40 g', options: [
    '2 cups cooked white rice + 9 Medjool dates + 4 oz chicken breast', '6 slices white bread + 3 bananas + 1 cup ketchup + 8 oz deli turkey',
    '1½ cups quick oats (dry) + 24 pieces dried mango + 45 g whey isolate', '10 rice cakes + 8 Medjool dates + 5 oz can tuna',
    '2 cups cooked white rice + 24 pieces dried mango + 4 oz chicken breast'] },
  w4: { id: 'w4', title: 'Overnight weigh-in', example: 'Weigh in 6:00 PM, first match 9:00 AM', carbs: 360, protein: '60 g', fat: '20–60 g',
    how: '3 meals of about 120 g carbs and 20 g protein each, with 20–60 g of fat added to the second one. Eat two before bed and the third when you wake up, before you compete.',
    options: [
      '1 cup cooked white rice + 4 Medjool dates + 3 oz chicken breast', '1 cup quick oats (dry) + 12 pieces dried mango + 25 g whey isolate',
      '4 slices white bread + 3 bananas + 3 oz can tuna', '6 rice cakes + 6 tbsp maple syrup + 4 oz deli meat'] },
};

const HM = /^(\d{1,2}):(\d{2})$/;
export const minutesOf = (hm?: string) => {
  const m = hm ? HM.exec(hm) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export interface Refuel {
  minutes: number;          // weigh-in to first match
  overnight: boolean;
  window: RefuelWindow;
  carbs: number;            // g: 1 g per minute (the overnight plan: 360 g)
  fromFruit: number;        // g of those carbs from fruit (one third)
  protein: [number, number] | null;   // g in all, only for waits of 4 hours or more
  waterOz: number;          // right off the scale
  saltG: number;
}

/** The refuel for a weigh-in and first match on the same day; a first match "before" the weigh-in means the next morning. */
export function refuelFor(weighIn: string, firstMatch: string, overnight = false): Refuel | null {
  const w = minutesOf(weighIn), f = minutesOf(firstMatch);
  if (w == null || f == null) return null;
  let minutes = f - w;
  if (overnight || minutes <= 0) { minutes += minutes <= 0 ? 24 * 60 : 0; overnight = true; }
  if (minutes < 15) return null;
  const window = overnight ? WINDOWS.w4 : minutes < 120 ? WINDOWS.w1 : minutes < 240 ? WINDOWS.w2 : WINDOWS.w3;
  const carbs = overnight ? 360 : Math.min(minutes, 360);
  const hours = minutes / 60;
  const protein: Refuel['protein'] = overnight ? [60, 60] : hours >= 4 ? [Math.round(10 * hours), Math.round(20 * hours)] : null;
  return { minutes, overnight, window, carbs, fromFruit: Math.round(carbs / 3), protein, waterOz: 28, saltG: 1 };
}

/** Between matches: 1 g of carbs a minute until the next one; protein only with 4 hours or more. */
export function betweenMatches(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  return { carbs: Math.min(m, 360), protein: m >= 240, waterOz: 16, saltMg: 500 };
}

export const clock = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
};
