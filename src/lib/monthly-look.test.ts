import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canLook, nextLook } from './monthly-look.ts';

const DAY = 24 * 60 * 60_000;
const start = Date.UTC(2026, 11, 10);

test('a server refusal blocks extra photo checks until next month', () => {
  const refused = { started: start, done: true, refused: true };
  assert.equal(canLook(refused, start, true), false);
  assert.equal(canLook(refused, Date.UTC(2027, 0, 1), true), true);
});

test('one look a month', () => {
  assert.equal(canLook(undefined, start), true);
  assert.equal(canLook({ started: start, done: true }, start + DAY), false);
  assert.equal(canLook({ started: start, done: true }, Date.UTC(2027, 0, 1)), true);
});

test('a look that stopped can be finished for three days', () => {
  assert.equal(canLook({ started: start }, start + 2 * DAY), true);
  assert.equal(canLook({ started: start }, start + 4 * DAY), false);
});

test('photos picked just after are part of it', () => {
  assert.equal(canLook({ started: start, done: true }, start + DAY, true), true);
  assert.equal(canLook({ started: start, done: true }, start + 4 * DAY, true), false);
});

test('the next look is on the first of the next month', () => {
  assert.equal(nextLook(start), Date.UTC(2027, 0, 1));
});
