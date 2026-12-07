// Seasoning ideas for every meal: same food, a different flavor. Spices, herbs, citrus and a few
// near-zero-calorie add-ins only (each under about 10 calories as used), so the meal's numbers don't move.
import type { ShownOption } from '../types';

export interface Seasoning { id: string; name: string; mix: string }
export type Flavor = 'meat' | 'fish' | 'egg' | 'pasta' | 'sweet' | 'shake';

const S = (id: string, name: string, mix: string): Seasoning => ({ id, name, mix });

export const SEASONINGS: Record<Flavor, Seasoning[]> = {
  meat: [
    S('lemon-pepper', 'Lemon pepper', 'lemon zest and a squeeze of juice, cracked black pepper, garlic powder'),
    S('taco', 'Taco', 'chili powder, cumin, garlic powder, onion powder, smoked paprika'),
    S('italian', 'Italian herb', 'dried oregano, basil, garlic powder, a pinch of red pepper flakes'),
    S('cajun', 'Cajun', 'paprika, a pinch of cayenne, garlic powder, onion powder, dried thyme'),
    S('teriyaki', 'Ginger-garlic', '1 tsp low-sodium soy sauce, ground ginger, garlic powder, green onion'),
    S('bbq', 'Smoky BBQ rub', 'smoked paprika, garlic powder, onion powder, chili powder, black pepper'),
    S('greek', 'Greek', 'dried oregano, lemon juice, garlic, dill'),
    S('curry', 'Curry', 'curry powder, turmeric, cumin, a pinch of cinnamon'),
  ],
  fish: [
    S('lemon-dill', 'Lemon dill', 'lemon juice and zest, dried dill, black pepper'),
    S('seafood', 'Seafood spice', 'paprika, celery seed, dry mustard, black pepper, a pinch of cayenne'),
    S('cajun', 'Blackened', 'paprika, a pinch of cayenne, garlic powder, onion powder, dried thyme'),
    S('teriyaki', 'Ginger-garlic', '1 tsp low-sodium soy sauce, ground ginger, garlic powder, green onion'),
    S('taco', 'Fish taco', 'chili powder, cumin, lime juice, cilantro'),
    S('italian', 'Garlic herb', 'garlic powder, parsley, basil, lemon'),
  ],
  egg: [
    S('everything', 'Everything bagel', 'everything-bagel seasoning (sesame, poppy seed, dried garlic and onion)'),
    S('southwest', 'Southwest', 'cumin, chili powder, 2 tbsp salsa'),
    S('hot', 'Hot sauce', 'a few dashes of hot sauce, black pepper'),
    S('herb', 'Fresh herb', 'chives or green onion, black pepper, a pinch of dill'),
    S('smoky', 'Smoky', 'smoked paprika, garlic powder, black pepper'),
    S('italian', 'Italian', 'dried oregano, basil, garlic powder'),
  ],
  pasta: [
    S('italian', 'Italian herb', 'dried oregano, basil, garlic powder'),
    S('arrabbiata', 'Spicy', 'red pepper flakes, garlic, black pepper'),
    S('lemon', 'Lemon garlic', 'lemon zest, garlic powder, parsley, black pepper'),
    S('basil', 'Fresh basil', 'fresh basil, cracked black pepper'),
    S('taco', 'Taco', 'chili powder, cumin, garlic powder, onion powder'),
  ],
  sweet: [
    S('cinnamon', 'Cinnamon', 'cinnamon, a drop of vanilla extract'),
    S('pumpkin', 'Pumpkin spice', 'pumpkin pie spice (cinnamon, ginger, nutmeg, cloves)'),
    S('cocoa', 'Chocolate', '1 tsp unsweetened cocoa powder, cinnamon'),
    S('vanilla', 'Vanilla', '½ tsp vanilla extract'),
    S('chai', 'Chai', 'cinnamon, ground ginger, cardamom, a pinch of black pepper'),
    S('citrus', 'Citrus', 'lemon or orange zest'),
  ],
  shake: [
    S('cocoa', 'Chocolate', '1 tsp unsweetened cocoa powder'),
    S('cinnamon', 'Cinnamon roll', 'cinnamon, a drop of vanilla extract'),
    S('pumpkin', 'Pumpkin spice', 'pumpkin pie spice'),
    S('vanilla', 'Vanilla', '½ tsp vanilla extract'),
    S('chai', 'Chai', 'cinnamon, ground ginger, cardamom'),
  ],
};

const FISH = /\b(salmon|tuna|cod|tilapia|white fish|fish|shrimp|halibut|pollock|haddock)\b/i;
const MEAT = /\b(chicken|beef|steak|turkey|pork|ham|sirloin|burger|hamburger|ground beef|tofu)\b/i;
const EGG = /\beggs?\b|egg whites/i;
const PASTA = /\b(pasta|spaghetti|penne|noodles?|macaroni|marinara|rotini|ziti)\b/i;
const SHAKE = /\b(whey|protein powder|shake|milk|smoothie)\b/i;

/** Which family of flavors fits a meal, from what's in it. */
export function flavorOf(o: Pick<ShownOption, 'name' | 'lines'>): Flavor {
  const t = [o.name, ...o.lines].join(' ');
  if (FISH.test(t)) return 'fish';
  if (PASTA.test(t)) return 'pasta';
  if (MEAT.test(t)) return 'meat';
  if (EGG.test(t)) return 'egg';
  // plain rice or potato with nothing sweet: savory spices suit it
  if (/\b(rice(?! cakes?)|potato(es)?)\b/i.test(t) && !/\b(honey|jam|banana|berries|yogurt|applesauce|oats|cream of rice)\b/i.test(t)) return 'meat';
  if (SHAKE.test(t) && !/\b(oats?|oatmeal|yogurt|cereal|cream of rice|bagel|bread|toast)\b/i.test(t)) return 'shake';
  return 'sweet';
}

export const seasoningsFor = (o: Pick<ShownOption, 'name' | 'lines'>) => SEASONINGS[flavorOf(o)];
