import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Meal, Photo, SavedMeal } from '@/api/generated/model';

import { inOrder, matchNames, usualMeals } from './usual-meals.ts';

const photo = (id: string) => ({ id }) as Photo;
const meal = (eatenAt: string, name: string, kcal: number, picture: Photo | null = null) =>
  ({ eatenAt, name, items: [], totals: { kcal }, photo: picture }) as unknown as Meal;
const saved = (id: string, name: string) => ({ id, name, items: [], totals: { kcal: 1 } }) as unknown as SavedMeal;

test('each meal once, with its latest numbers and latest photo', () => {
  const [oats, ...rest] = usualMeals(
    [
      meal('2026-12-01T08:00:00Z', 'oats ', 200, photo('old')),
      meal('2026-12-10T08:00:00Z', 'Oats', 230, photo('new')),
      meal('2026-12-20T08:00:00Z', 'Oats', 250),
    ],
    [],
  );
  assert.equal(rest.length, 0);
  assert.deepEqual([oats.name, oats.totals.kcal, oats.photo?.id, oats.times], ['Oats', 250, 'new', 3]);
});

test('eaten most first, then newest, then saved ones never logged', () => {
  const meals = usualMeals(
    [
      meal('2026-12-01T08:00:00Z', 'Dal rice', 400),
      meal('2026-12-02T08:00:00Z', 'Dal rice', 400),
      meal('2026-12-03T08:00:00Z', 'Dosa', 300),
      meal('2026-12-04T08:00:00Z', 'Wrap', 300),
    ],
    [saved('a', 'Banana bread'), saved('b', 'dosa')],
  );
  assert.deepEqual(meals.map((m) => m.name), ['Dal rice', 'Wrap', 'Dosa', 'Banana bread']);
  assert.deepEqual(meals.map((m) => m.savedId), [null, null, 'b', 'a']);
});

test('matches the start of any word', () => {
  const list = [{ name: 'Paneer bhurji' }, { name: 'Egg bhurji' }, { name: 'Trail mix' }];
  assert.equal(matchNames(list, 'BHU').length, 2);
  assert.equal(matchNames(list, 'rail').length, 0);
  assert.equal(matchNames(list, ' ').length, 3);
});

test('a removed meal stays away until it is logged again', () => {
  const on = (day: string) => ({ ...meal(`${day}T08:00:00Z`, 'Cake', 300), createdAt: `${day}T08:01:00Z` });
  const first = on('2026-12-01');
  const [cake] = usualMeals([first], []);
  const removed = { [cake.key]: cake.newest };
  assert.equal(usualMeals([first], [], removed).length, 0);
  assert.equal(usualMeals([first, on('2026-12-05')], [], removed).length, 1);
});

test('a kept order holds when counts change, with new meals last', () => {
  const meals = usualMeals(
    [
      meal('2026-12-01T08:00:00Z', 'Poha', 300),
      meal('2026-12-02T08:00:00Z', 'Poha', 300),
      meal('2026-12-03T08:00:00Z', 'Idli', 200),
      meal('2026-12-04T08:00:00Z', 'Dosa', 400),
    ],
    [],
  );
  assert.deepEqual(inOrder(meals, ['dosa', 'poha']).map((m) => m.name), ['Dosa', 'Poha', 'Idli']);
});
