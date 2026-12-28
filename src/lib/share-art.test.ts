import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { shareArt } from './share-art.ts';

test('shared recipe pages have the same ingredient pictures as the app', () => {
  const served = readFileSync(new URL('../../backend/internal/api/share_page/foods.json', import.meta.url), 'utf8');
  assert.equal(served, shareArt(), 'Run: node scripts/make-share-art.ts');
});
