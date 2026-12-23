import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError } from '@/api/client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Don't retry requests the server rejected (4xx); do retry network blips once.
      retry: (count, error) =>
        !(error instanceof ApiError && error.status < 500) && count < 1,
    },
  },
});

// Refetch stale queries when the app comes back to the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
}

/** Every meals list query starts with this key; invalidate it after any write. */
export const MEALS_LIST_KEY = ['/meals'] as const;

/** Key prefix for the saved meals list. */
export const SAVED_MEALS_LIST_KEY = ['/saved-meals'] as const;

/** Key prefixes for supplements: the stack, and intakes (any date range). */
export const SUPPLEMENTS_LIST_KEY = ['/supplements'] as const;
export const SUPPLEMENT_INTAKES_KEY = ['/supplement-intakes'] as const;

/** Key prefixes for the Tavern board and cook profiles (and their pinned meals). */
export const TAVERN_KEY = ['/tavern'] as const;
export const COOKS_KEY = ['/cooks'] as const;

/** The recipes list. Each recipe is cached under its own /recipes/{id} key. */
export const RECIPES_KEY = ['/recipes'] as const;
