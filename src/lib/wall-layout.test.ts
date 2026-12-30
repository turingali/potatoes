import assert from 'node:assert/strict';
import { test } from 'node:test';

import { arrange, layOut, onTop, wallShape, type WallShape } from './wall-layout.ts';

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

test('small and large walls use only food positions and size', () => {
  for (const shape of SHAPES) {
    for (const count of [8, 164]) {
      const layout = layOut(count, shape, 340, 480);
      assert.deepEqual(Object.keys(layout).sort(), ['size', 'spots']);
      assert.equal(layout.spots.length, count);
    }
  }
});

test('share links default to pile unless they name a valid shape', () => {
  for (const shape of SHAPES) assert.equal(wallShape(shape), shape);
  for (const value of [undefined, 'unknown', 'constructor', ['heart']]) assert.equal(wallShape(value), 'pile');
});

test('a moved food stays put on the pile, on top, and only there', () => {
  const moved = { place: { x: 0.25, y: -0.5, movedAt: 2 } };
  const before = { place: { x: 0, y: 0, movedAt: 1 } };
  const foods = [moved, {}, before];
  const { spots, size } = arrange(foods, 'pile', 400, 600);
  assert.deepEqual(spots[0], { x: 100, y: -300 + size * 0.6 }, 'whole at the edge');
  assert.deepEqual(arrange(foods, 'pile', 400, 600).spots[1], layOut(3, 'pile', 400, 600).spots[1]);
  assert.deepEqual(arrange(foods, 'heart', 400, 600), layOut(3, 'heart', 400, 600));
  assert.deepEqual([...foods].sort(onTop), [{}, before, moved]);
});
