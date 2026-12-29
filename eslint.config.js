// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'src/api/generated/*'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    // These two open pages on their own, not from a tap.
    ignores: ['src/lib/navigation.ts', 'src/lib/incoming-share.ts', 'src/app/oauth-return.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo-router',
              importNames: ['useRouter', 'router', 'Link'],
              message: 'Use useRouter from @/lib/navigation, so a double tap opens one page.',
            },
          ],
        },
      ],
    },
  },
]);
