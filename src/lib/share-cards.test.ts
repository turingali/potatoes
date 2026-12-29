import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Meal } from '@/api/generated/model';

import { dayMealsToShow, ingredientLines, knownNumbers, mainNumbers } from './share-cards.ts';

const none = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
const meal = (id: string, hour: string, kcal: number, photo = true) =>
  ({ id, eatenAt: `2026-12-29T${hour}:00:00Z`, totals: { ...none, kcal }, ...(photo && { photo: { id } }) }) as unknown as Meal;

test('a day shows its four biggest meals with a photo, in the order they were eaten', () => {
  const day = [meal('e', '20', 500), meal('a', '08', 100), meal('x', '09', 900, false), meal('b', '10', 300), meal('c', '12', 400), meal('d', '16', 200)];
  assert.deepEqual(dayMealsToShow(day).map((m) => m.id), ['b', 'c', 'd', 'e']);
});

test('numbers nobody knows are left out', () => {
  assert.equal(knownNumbers(none), null);
  assert.equal(knownNumbers({ ...none, kcal: 461.6 })?.kcal, 462);
  assert.equal(knownNumbers({ ...none, proteinG: 12 })?.proteinG, 12);
});

test('a small card shows only the numbers it knows', () => {
  assert.deepEqual(mainNumbers({ ...none, carbsG: 20 }), []);
  assert.deepEqual(mainNumbers({ ...none, kcal: 90, fiberG: 3.6 }).map((n) => n.value), [90, 4]);
});

test('a long list of ingredients says how many are left', () => {
  const nine = Array.from({ length: 9 }, (_, i) => String(i));
  assert.deepEqual(ingredientLines(nine, 7), { shown: nine.slice(0, 6), more: 3 });
  assert.deepEqual(ingredientLines(nine.slice(0, 7), 7), { shown: nine.slice(0, 7), more: 0 });
});
