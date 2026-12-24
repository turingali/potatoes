import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FOOD_SPRITES, TUMBLE_STRIPS } from './food-sprites.ts';
import { ingredientSprite, RULE_SPRITES } from './ingredient-sprite.ts';

const cases: [string, string][] = [
  ['Red onion, finely chopped', 'onion'],
  ['Spring onions', 'springonion'],
  ['Sweet potato', 'sweetpotato'],
  ['Baby potatoes', 'potato'],
  ['Green chillies', 'greenchilli'],
  ['Dried red chilies', 'chilli'],
  ['Red chilli powder', 'spice'],
  ['Red chili flakes', 'spice'],
  ['Red bell pepper', 'bellpepper'],
  ['Black pepper', 'pepper'],
  ['Salt and pepper', 'salt'],
  ['Paneer cubes', 'paneer'],
  ['Basmati rice', 'rice'],
  ['Garlic cloves', 'garlic'],
  ['Garlic powder', 'spice'],
  ['Chicken thighs', 'chicken'],
  ['Chicken stock', 'stock'],
  // Words hiding inside other words
  ['Pineapple', 'pineapple'],
  ['Eggplant', 'eggplant'],
  ['Goat meat', 'meat'],
  ['Orange juice', 'orange'],
  ['Ice cubes', 'ice'],
  ['Rice', 'rice'],
  ['Steak', 'meat'],
  ['Oats', 'oats'],
  // Named after another food
  ['Coconut milk', 'coconut'],
  ['Peanut butter', 'nuts'],
  ['Butter', 'butter'],
  ['Ice cream', 'yogurt'],
  ['Cream cheese', 'cheese'],
  ['Olive oil', 'oil'],
  ['Rice vinegar', 'vinegar'],
  ['Egg noodles', 'noodles'],
  ['Corn flour', 'flour'],
  ['Kidney beans', 'beans'],
  ['Soy sauce', 'soysauce'],
  ['Kasuri methi', 'herbs'],
  ['Moong dal', 'lentils'],
];

test('matches ingredients to sprites', () => {
  const wrong = cases.filter(([name, want]) => ingredientSprite(name) !== want);
  assert.deepEqual(wrong.map(([name, want]) => `${name}: got ${ingredientSprite(name)}, want ${want}`), []);
});

test('unknown foods get the bowl', () => {
  assert.equal(ingredientSprite('Xanthan gum'), 'bowl');
  assert.equal(ingredientSprite(''), 'bowl');
});

test('every rule points at a sprite, and every sprite is reachable', () => {
  const used = new Set<string>([...RULE_SPRITES, 'bowl']);
  assert.deepEqual([...used].filter((s) => !(s in FOOD_SPRITES)), []);
  assert.deepEqual(Object.keys(FOOD_SPRITES).filter((s) => !used.has(s)), []);
  for (const strip of Object.values(TUMBLE_STRIPS)) assert.match(strip, /^data:image\/png;base64,/);
});
