// Data model from SPEC.md section 4, plus the teammate profile and the shown options.
export type FoodId = string;
export type OptionId = string;
export type Unit = '' | 'cup' | 'oz' | 'tbsp' | 'tsp';

export interface Food {
  name: string; plural: string; unit: Unit;
  per: number; P: number; C: number; F: number;
  g: number;            // grams in `per` of `unit` (ml for drinks)
  liquid?: boolean;     // shown in ml and fl oz
  fiber: number;        // grams of fiber in `per` of `unit`
  Na: number;           // mg of sodium in `per` of `unit`
  brand?: string;       // set when the wrestler's pantry item (its label) replaced the built-in numbers
}
export interface Option {
  name: string;
  items: [FoodId, number][];
  why: string;
}
export type Phase = 'before' | 'after' | null;
export interface Macros3 { P: number; C: number; F: number }
export interface Macros extends Macros3 { kcal: number }
export interface Slot {
  id: string; label: string; time: string; why: string;
  target: Macros3;
  mult: number;
  phase: Phase;
  light?: boolean;   // before weigh-in: foods that weigh little for their calories
  options: OptionId[];
  k?: number;   // evens out a day built from other days' meals (see dualDay); 1 when left out
  at?: string;  // a clock time from the wrestler's practice times ("12:15–1:15 pm", "by 6:30 pm")
}
export interface DayType {
  id: string; tab: string; title: string; why: string;
  water: { targetOz: number; why: string };
  tips: string[]; slots: Slot[];
}
export interface Plan {
  foods: Record<FoodId, Food>;
  options: Record<OptionId, Option>;
  days: DayType[];
}

export type Taste = 'sweet' | 'savory' | 'both';

export interface Profile {
  favorites: string[];
  avoid: string;
  taste: Taste;
  goals: string[];
  goalNote: string;
  weight: number;       // lb
  goalWeight: number;   // lb
  goalDate: string;     // yyyy-mm-dd
  custom: { kcal?: number; P?: number; C?: number; F?: number; waterOz?: number };
  carbSplit: number;    // % of carbs before practice on training days
  /** Optional: % less salt on the 2 days before weigh-in and before an after-school weigh-in (0 = off, keep salt normal). */
  saltCut?: number;
  ai: { on: boolean; adult: boolean; code: string };
  leniency: { level: 0 | 1 | 2; day: number; since?: string };   // flex day size, the usual flex weekday (0 = Sunday), the day it was turned on
  reminders: string;    // the wrestler's own reminders or quotes, one per line (shown when the app opens)
  share: { on: boolean; name: string; code: string };   // send the log to the coach
  pantry: { only: boolean };   // only suggest meals made from what's in the pantry
}

/** A Nutrition Facts label, per serving. grams: the serving's weight (ml for drinks), when known. */
export interface Label { kcal: number; P: number; C: number; F: number; fiber?: number; Na?: number; grams?: number }
/** One ingredient's numbers in a meal's details. */
export interface Detail { line: string; P: number; C: number; F: number; fiber?: number; Na?: number; brand?: string }

export type PantryCategory = 'protein' | 'grains' | 'produce' | 'dairy' | 'snacks' | 'drinks' | 'other';
/** Something in the wrestler's pantry or fridge: scanned (USDA), listed by Gemini, or typed. */
export interface PantryItem {
  id: string;
  name: string;
  category: PantryCategory;
  amount?: string;             // "2 boxes", optional
  brand?: string;
  upc?: string;
  serving?: string;            // "1 cup (45 g)", from the label
  label?: Label;               // per serving, from the package (scanned) or typed in
  source: 'scan' | 'gemini' | 'typed';
  added: string;               // yyyy-mm-dd
  out?: boolean;               // out of stock for now: kept on the list, left out of meal matching
}

/** An option card as the carousel shows it: from the built-in library or from Gemini. */
export interface ShownOption {
  key: string;                 // 'lib:b1', 'ai:…' (Gemini) or 'my:…' (the teammate's own meal)
  source: 'library' | 'ai' | 'mine';
  name: string;
  lines: string[];
  macros: Macros;
  why: string;
  pantry?: boolean;            // made only from foods in the pantry
  grams?: number;              // total weight of the meal (drinks counted as 1 g per ml)
  fiber?: number;              // grams, when known
  Na?: number;                 // mg of sodium, when known
  detail?: Detail[];           // per ingredient, for the details dropdown
  estimated?: number;          // fiber and sodium were counted from the food list; this many lines weren't on it
}

/** A Gemini option (through the team server), or a teammate's own meal (key 'my:…'). */
export interface AiOption {
  key: string;
  name: string;
  lines: string[];
  P: number; C: number; F: number;
  why: string;
  taste?: 'sweet' | 'savory';
  pantry?: boolean;            // Gemini made it from the pantry only (checked on the server)
  grams?: number;              // total weight, when known
  fiber?: number; Na?: number; // when known
  detail?: Detail[];
}

/** A food the wrestler ate and logged at a meal (searched, scanned, from the pantry, their own meal, typed numbers or counted by Gemini).
 *  The numbers are for the amount eaten. */
export interface LoggedFood {
  id: string;
  name: string;
  amount: string;              // "1.5 servings", "120 g"
  P: number; C: number; F: number; kcal: number;
  fiber?: number; Na?: number;
  brand?: string;
  src: 'food' | 'usda' | 'off' | 'pantry' | 'mine' | 'quick' | 'ai' | 'munchmark' | 'meal';   // meal: an ingredient of an eaten planned meal
  /** Set once the amount is edited: the numbers as first logged, and how many times that amount was eaten. */
  base?: { amount: string; P: number; C: number; F: number; kcal: number; fiber?: number; Na?: number };
  x?: number;   // munchmark: logged in Munchmark and brought over by the link
}
