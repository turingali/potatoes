import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pressKey, type PadKey } from './number-pad.ts';

const type = (keys: string, decimals = true, from = '') =>
  [...keys].reduce((text, key) => pressKey(text, (key === '<' ? 'delete' : key) as PadKey, decimals), from);

test('types numbers exactly as pressed', () => {
  assert.equal(type('320'), '320');
  assert.equal(type('18.5'), '18.5');
});

test('a leading zero is replaced, and a leading point gets one', () => {
  assert.equal(type('05'), '5');
  assert.equal(type('.5'), '0.5');
  assert.equal(type('0.5'), '0.5');
});

test('one point, and none for calories', () => {
  assert.equal(type('1.2.3'), '1.23');
  assert.equal(type('32.0', false), '320');
});

test('stops at five digits and two decimals', () => {
  assert.equal(type('1234567'), '12345');
  assert.equal(type('1.2345'), '1.23');
});

test('delete removes one digit, and does nothing when empty', () => {
  assert.equal(type('<', true, '320'), '32');
  assert.equal(type('<<', true, '3'), '');
});
