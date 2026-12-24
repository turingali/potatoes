import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ingredientIcon } from './ingredient-icon.ts';

test('matches common ingredients, specific words first', () => {
  assert.equal(ingredientIcon('Red onion, finely chopped'), '🧅');
  assert.equal(ingredientIcon('Spring onions'), '🌱');
  assert.equal(ingredientIcon('Sweet potato'), '🍠');
  assert.equal(ingredientIcon('Baby potatoes'), '🥔');
  assert.equal(ingredientIcon('Green chillies'), '🌶️');
  assert.equal(ingredientIcon('Paneer cubes'), '🧀');
  assert.equal(ingredientIcon('Basmati rice'), '🍚');
  assert.equal(ingredientIcon('Garlic cloves'), '🧄');
  assert.equal(ingredientIcon('Chicken thighs'), '🍗');
});

test('falls back to a bowl', () => {
  assert.equal(ingredientIcon('Xanthan gum'), '🥣');
});
