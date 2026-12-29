import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Item } from '@/api/generated/model';

import { matchFoods, pastFoods } from './past-foods.ts';

const food = (name: string, kcal: number) => ({ name, kcal, amount: 100, unit: 'g' }) as Item;
const meal = (eatenAt: string, ...items: Item[]) => ({ eatenAt, items });
const names = (foods: Item[]) => foods.map((f) => f.name);

test('each food once, with its latest numbers', () => {
  const foods = pastFoods([
    meal('2026-12-01T08:00:00Z', food('oats ', 200)),
    meal('2026-12-20T08:00:00Z', food('Oats', 250)),
  ]);
  assert.deepEqual(foods.map((f) => [f.name, f.kcal]), [['Oats', 250]]);
});

test('eaten most first, then newest', () => {
  const foods = pastFoods([
    meal('2026-12-01T08:00:00Z', food('Roti', 120)),
    meal('2026-12-02T08:00:00Z', food('Roti', 120), food('Dal', 180)),
    meal('2026-12-03T08:00:00Z', food('Curd', 100)),
  ]);
  assert.deepEqual(names(foods), ['Roti', 'Curd', 'Dal']);
});

test('matches the start of any word', () => {
  const foods = [food('Paneer bhurji', 320), food('Egg bhurji', 200), food('Trail mix', 150)];
  assert.deepEqual(names(matchFoods(foods, 'BHU')), ['Paneer bhurji', 'Egg bhurji']);
  assert.deepEqual(names(matchFoods(foods, 'rail')), []);
  assert.equal(matchFoods(foods, ' ').length, 3);
});
