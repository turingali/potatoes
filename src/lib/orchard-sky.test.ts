import assert from 'node:assert/strict';
import { test } from 'node:test';

import { orchardPhase } from './orchard-sky.ts';

test('the orchard follows local time across each transition and midnight', () => {
  for (const [hour, minute, expected] of [
    [4, 59, 'night'],
    [5, 0, 'morning'],
    [9, 59, 'morning'],
    [10, 0, 'day'],
    [16, 59, 'day'],
    [17, 0, 'evening'],
    [19, 59, 'evening'],
    [20, 0, 'night'],
    [23, 59, 'night'],
    [0, 0, 'night'],
  ] as const) {
    assert.equal(orchardPhase(new Date(2026, 5, 1, hour, minute)), expected, `${hour}:${minute}`);
  }
});
