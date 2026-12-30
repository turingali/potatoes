import assert from 'node:assert/strict';
import { test } from 'node:test';

import { repeats, sittings } from './same-food.ts';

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

test('what the AI calls the same food shows once, and the whole photo wins over a piece', () => {
  const piece = { taken: 2 * MINUTE, same: 'cake', piece: true };
  const cake = { taken: MINUTE, same: 'cake' };
  const older = { taken: 0, same: 'cake' };
  assert.deepEqual([...repeats([piece, cake, older])], [older, piece]);
  assert.equal(repeats([cake, { taken: 0, same: 'soup' }]).size, 0);
});

test('only foods from one sitting are compared', () => {
  const at = (taken: number) => ({ taken });
  const foods = [at(9 * DAY), at(DAY + 170 * MINUTE), at(DAY + 100 * MINUTE), at(DAY), at(DAY - 20 * MINUTE)];
  assert.deepEqual(sittings(foods), [foods.slice(1, 4)]);
});

test('two dishes of one meal both stay', () => {
  assert.equal(repeats([{ taken: MINUTE, print: print(0) }, { taken: 0, print: print(135) }]).size, 0);
});

test('without a print nothing is a repeat', () => {
  assert.equal(repeats([{ taken: 0 }, { taken: 0 }]).size, 0);
});
