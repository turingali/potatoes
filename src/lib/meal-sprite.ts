import type { FoodSprite } from './food-sprites';
import { firstFood, ingredientSprite } from './ingredient-sprite.ts';

/** Dishes that aren't ingredients, for when nothing in the name is. */
const DISHES: [FoodSprite, RegExp][] = [
  ['rice', /\b(biryani|pulao|pulav|khichdi|risotto|sushi)\b/],
  ['roti', /\b(idli|idly|uttapam|chilla|cheela|thepla|puri|poori|kulcha|bhatura|burrito|quesadilla|tacos?|thali)\b/],
  ['bread', /\b(sandwich|burger|pizza|cake|cookies?|biscuits?)\b/],
  ['potato', /\b(fries|samosas?|chips)\b/],
  ['strawberry', /\bfruits?\b/],
];

/** Words that say how a dish is made or served, not what it is. */
const SERVING = /\b(wraps?|rolls?|masala|bowl)\b/g;
/** A flavour in front of the food it goes on: butter chicken, lemon rice, garlic bread. */
const FLAVOUR = /^\s*(butter|garlic|lemon|chill?i|pepper|ginger|honey)\s+(?=[a-z])(?!and\b)/;

/**
 * The picture for a whole meal: the first food its name mentions, so "Oats and milk" is oats. If
 * the name says nothing ("Lunch"), its foods are tried in turn. A bowl if none are known.
 */
export function mealSprite(name: string, foods: string[] = []): FoodSprite {
  for (const text of [name, ...foods]) {
    const full = text.toLowerCase();
    const plain = full.replace(SERVING, ' ').replace(FLAVOUR, '');
    const found =
      firstFood(plain) ?? DISHES.find(([, re]) => re.test(full))?.[0] ?? ingredientSprite(full);
    if (found !== 'bowl') return found;
  }
  return 'bowl';
}
