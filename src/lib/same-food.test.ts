import assert from 'node:assert/strict';
import { test } from 'node:test';

import { repeats } from './same-food.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** A print that differs from all zeroes in this many answers. */
const print = (bits: number) => Array.from({ length: 16 }, (_, i) => {
  const here = Math.min(32, Math.max(0, bits - i * 32));
  return here === 32 ? -1 : (1 << here) - 1;
});

test('a copy is a repeat, whenever it was saved', () => {
  const foods = [{ taken: 30 * DAY, print: print(0) }, { taken: 0, print: print(60) }];
  assert.deepEqual([...repeats(foods)], [foods[1]]);
});

test('two shots of a plate are one food, but the same dish on another day is not', () => {
  const now = { taken: 30 * DAY, print: print(0) };
  const justBefore = { taken: 30 * DAY - 2 * MINUTE, print: print(105) };
  const lastWeek = { taken: 23 * DAY, print: print(105) };
  assert.deepEqual([...repeats([now, justBefore])], [justBefore]);
  assert.equal(repeats([now, lastWeek]).size, 0);
});

test('two dishes of one meal both stay', () => {
  assert.equal(repeats([{ taken: MINUTE, print: print(0) }, { taken: 0, print: print(135) }]).size, 0);
});

test('without a print nothing is a repeat', () => {
  assert.equal(repeats([{ taken: 0 }, { taken: 0 }]).size, 0);
});
