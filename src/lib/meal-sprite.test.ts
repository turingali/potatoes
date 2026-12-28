import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mealSprite } from './meal-sprite.ts';

const cases: [string, string][] = [
  ['Paneer wrap', 'paneer'],
  ['Chicken roll', 'chicken'],
  ['Oats and milk', 'oats'],
  ['Mango lassi', 'mango'],
  ['Rajma chawal', 'beans'],
  ['Paneer rice', 'paneer'],
  ['Masala dosa', 'roti'],
  ['Berry pancakes', 'roti'],
  ['Butter chicken', 'chicken'],
  ['Paneer butter masala', 'paneer'],
  ['Lemon rice', 'rice'],
  ['Garlic bread', 'bread'],
  ['Peanut butter toast', 'nuts'],
  ['Hakka noodles', 'noodles'],
  ['Penne arrabbiata', 'pasta'],
  ['Masala chai', 'tea'],
  ['Ice cream', 'yogurt'],
  ['Chicken biryani', 'chicken'],
  ['Veg biryani', 'rice'],
  ['Veg burger', 'bread'],
  ['Fruit bowl', 'strawberry'],
  // Nothing left after the serving words
  ['Wrap', 'roti'],
  ['Butter', 'butter'],
  ['Lunch', 'bowl'],
];

test('a meal gets the first food in its name', () => {
  const wrong = cases.filter(([name, want]) => mealSprite(name) !== want);
  assert.deepEqual(wrong.map(([name, want]) => `${name}: got ${mealSprite(name)}, want ${want}`), []);
});

test('a name that says nothing falls back to the foods in it', () => {
  assert.equal(mealSprite('Lunch', ['Xanthan gum', 'Curd', 'Rice']), 'yogurt');
  assert.equal(mealSprite('Lunch', []), 'bowl');
});
