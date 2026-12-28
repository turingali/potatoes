import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

/** Drawn as pictures or animated, so they set their own measurements. */
const OWN_LOOK = ['like-button', 'my-dishes-note', 'calendar-picture', 'hand-tabs'];

const screens = globSync('src/**/*.tsx').filter((path) => !OWN_LOOK.some((name) => path.includes(name)));

function linesMatching(pattern: RegExp) {
  return screens.flatMap((path) =>
    readFileSync(path, 'utf8')
      .split('\n')
      .flatMap((line, i) => (pattern.test(line) ? [`${path}:${i + 1} ${line.trim()}`] : [])),
  );
}

test('finds the screens', () => assert.ok(screens.length > 50));

test('lines use border.hold, border.touch or border.picked', () => {
  assert.deepEqual(linesMatching(/border\w*Width: *([\d.]+|StyleSheet)/), []);
});

test('cards spread card(colors) instead of writing the surface out again', () => {
  const copies = screens.filter((path) =>
    [...readFileSync(path, 'utf8').matchAll(/\n {2}\w+: \{\n(.*?)\n {2}\},/gs)].some(
      ([, style]) =>
        style.includes('backgroundColor: colors.surface,') &&
        style.includes('borderRadius: radius.lg,') &&
        style.includes('borderColor: colors.border,'),
    ),
  );
  assert.deepEqual(copies, []);
});

test('spacing stays on the scale', () => {
  assert.deepEqual(linesMatching(/(padding|margin|gap)\w*: *(3|5|6|7|9|10|11|13|14|15)\b/i), []);
});
