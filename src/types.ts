// Data model from SPEC.md section 4, plus the teammate profile and the shown options.
export type FoodId = string;
export type OptionId = string;
export type Unit = '' | 'cup' | 'oz' | 'tbsp' | 'tsp';

export interface Food {
  name: string; plural: string; unit: Unit;
  per: number; P: number; C: number; F: number;
  g: number;            // grams in `per` of `unit` (ml for drinks)
  liquid?: boolean;     // shown in ml and fl oz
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
  ai: { on: boolean; adult: boolean; code: string };
  leniency: { level: 0 | 1 | 2; day: number; since?: string };   // flex day size, the usual flex weekday (0 = Sunday), the day it was turned on
  reminders: string;    // the wrestler's own reminders or quotes, one per line (shown when the app opens)
  share: { on: boolean; name: string; code: string };   // send the log to the coach
  pantry: { only: boolean };   // only suggest meals made from what's in the pantry
}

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
  label?: { kcal: number; P: number; C: number; F: number };   // per serving, from USDA
  source: 'scan' | 'gemini' | 'typed';
  added: string;               // yyyy-mm-dd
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
}
