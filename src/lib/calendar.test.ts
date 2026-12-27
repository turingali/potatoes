import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Meal } from '@/api/generated/model';

import { monthWeeks, photoByDay } from './calendar.ts';

const meal = (day: number, hour: number, kcal: number, photo?: string, month = 11) =>
  ({
    eatenAt: new Date(2026, month, day, hour).toISOString(),
    totals: { kcal },
    photo: photo ? { id: photo } : undefined,
  }) as Meal;

test('weeks start on Monday and hold every day once', () => {
  const weeks = monthWeeks(new Date(2026, 11, 28));
  assert.deepEqual(weeks[0], [null, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(weeks.at(-1), [28, 29, 30, 31, null, null, null]);
  assert.equal(weeks.flat().filter(Boolean).length, 31);
});

test('a month that starts on Sunday needs six weeks', () => {
  assert.equal(monthWeeks(new Date(2026, 10, 1)).length, 6);
});

test('a day shows the photo from its biggest meal', () => {
  const photos = photoByDay(
    [meal(4, 9, 300, 'small'), meal(4, 13, 700, 'big'), meal(4, 20, 900), meal(5, 9, 200)],
    new Date(2026, 11, 28),
  );
  assert.equal(photos.get(4)?.id, 'big');
  assert.equal(photos.has(5), false);
});

test('meals of the same size show the newest, and other months are left out', () => {
  const photos = photoByDay(
    [meal(4, 13, 0, 'later'), meal(4, 9, 0, 'earlier'), meal(6, 9, 0, 'november', 10)],
    new Date(2026, 11, 28),
  );
  assert.equal(photos.get(4)?.id, 'later');
  assert.equal(photos.has(6), false);
});
