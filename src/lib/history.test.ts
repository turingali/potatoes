import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Meal, SupplementIntake } from '@/api/generated/model';

import { groupByDay, mainMeal } from './history.ts';

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

test('days and what is in them are newest first, with meals and supplements together', () => {
  const meals = [
    { id: 'breakfast', eatenAt: at(27, 8) },
    { id: 'old', eatenAt: at(3, 13) },
    { id: 'dinner', eatenAt: at(27, 20) },
  ] as Meal[];
  const intakes = [
    { id: 'whey', takenAt: at(27, 9) },
    { id: 'creatine', takenAt: at(28, 9) },
  ] as SupplementIntake[];
  assert.deepEqual(
    groupByDay(meals, intakes).map((d) => [d.day.getDate(), d.meals.map((m) => m.id), d.intakes.map((i) => i.id)]),
    [
      [28, [], ['creatine']],
      [27, ['dinner', 'breakfast'], ['whey']],
      [3, ['old'], []],
    ],
  );
});

test('a day is pictured by its biggest meal with a photo, or its biggest meal when none has one', () => {
  const meal = (id: string, kcal: number, photo = false) =>
    ({ id, eatenAt: at(27, 8), totals: { kcal }, photo: photo ? { id } : undefined }) as Meal;
  assert.equal(mainMeal([meal('small', 200, true), meal('big', 900), meal('mid', 400, true)])?.id, 'mid');
  assert.equal(mainMeal([meal('small', 200), meal('big', 900)])?.id, 'big');
  assert.equal(mainMeal([]), undefined);
});
