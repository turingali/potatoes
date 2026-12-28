import { useRoute } from 'expo-router';
import type { ComponentType } from 'react';

import { ScreenContext } from '@/lib/theme';

export function withScreenTheme(Screen: ComponentType) {
  return function ThemedScreen() {
    return (
      <ScreenContext value={routePalette(useRoute().name)}>
        <Screen />
      </ScreenContext>
    );
  };
}

export function routePalette(name: string) {
  switch (name) {
    case 'recipe/[id]':
    case 'recipe-edit':
      return 'recipe';
    case 'cook/[username]':
      return 'tavern';
    case 'import-recipe':
      return 'saved';
    case 'log-meal':
    case 'post-dish':
    case 'saved-meal':
      return 'log';
    default:
      return 'today';
  }
}
