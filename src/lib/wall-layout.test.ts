import assert from 'node:assert/strict';
import { test } from 'node:test';

import { layOut, type WallShape } from './wall-layout.ts';

const SHAPES: WallShape[] = ['pile', 'banana', 'heart', 'mug'];

test('every food gets its own place inside the wall', () => {
  for (const shape of SHAPES) {
    for (const count of [1, 2, 24, 164, 1500]) {
      const { spots, size } = layOut(count, shape, 340, 480);
      assert.equal(spots.length, count, `${shape} ${count}`);
      assert.equal(new Set(spots.map(({ x, y }) => `${x},${y}`)).size, count, `${shape} ${count} overlaps`);
      assert.ok(size > 0);
      for (const { x, y } of spots) {
        assert.ok(Math.abs(x) <= 170.5 && Math.abs(y) <= 240.5, `${shape} ${count} is off the wall at ${x},${y}`);
      }
    }
  }
});

test('more food makes each one smaller', () => {
  for (const shape of SHAPES) assert.ok(layOut(400, shape, 340, 480).size < layOut(60, shape, 340, 480).size, shape);
});

test('an empty wall has no places', () => {
  assert.deepEqual(layOut(0, 'heart', 340, 480), { spots: [], size: 0 });
  assert.deepEqual(layOut(5, 'pile', 0, 0), { spots: [], size: 0 });
});
