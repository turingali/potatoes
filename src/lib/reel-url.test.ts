import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findReelUrl } from './reel-url.ts';

test('finds the reel link inside Instagram share text', () => {
  const text = 'Check out this reel by @cook https://www.instagram.com/reel/C9xYz12AbCd/?igsh=abc123 so good!';
  assert.equal(findReelUrl(text), 'https://www.instagram.com/reel/C9xYz12AbCd/?igsh=abc123');
});

test('accepts posts, tv, reels and user-prefixed links', () => {
  for (const url of [
    'https://instagram.com/p/C9xYz12AbCd/',
    'https://m.instagram.com/tv/C9xYz12AbCd',
    'https://www.instagram.com/reels/C9xYz12AbCd/',
    'https://www.instagram.com/some.cook/reel/C9xYz12AbCd/',
  ]) {
    assert.ok(findReelUrl(url), url);
  }
});

test('drops trailing punctuation', () => {
  assert.equal(findReelUrl('(https://www.instagram.com/reel/C9xYz12AbCd/).'), 'https://www.instagram.com/reel/C9xYz12AbCd/');
});

test('rejects other links and Instagram pages that are not posts', () => {
  for (const text of [
    'https://www.tiktok.com/@cook/video/123',
    'https://www.instagram.com/some.cook/',
    'https://evil.com/?x=https://www.instagram.com',
    'https://instagram.com.evil.com/reel/C9xYz12AbCd/',
    'no link here',
  ]) {
    assert.equal(findReelUrl(text), null, text);
  }
});
