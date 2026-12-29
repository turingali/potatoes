import { useQueries } from '@tanstack/react-query';
import { addDays, isToday, startOfToday, subDays } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getListMealsQueryOptions, useListSavedMeals } from '@/api/generated/endpoints';

import { useRemovedMeals } from './removed-meals';
import { usualMeals } from './usual-meals';

/** The server lists up to 62 days at once, so about a year takes six. */
const WINDOW_DAYS = 60;
const WINDOWS = 6;

/** The past year's meals: `logged` as they were, and `meals` each once, ready to log again. */
export function useUsualMeals() {
  const [today, setToday] = useState(startOfToday);
  // The Saved tab stays open in the background, so its last day moves along.
  useFocusEffect(useCallback(() => setToday((day) => (isToday(day) ? day : startOfToday())), []));

  const end = addDays(today, 1);
  const windows = useQueries({
    queries: Array.from({ length: WINDOWS }, (_, i) =>
      getListMealsQueryOptions({
        from: subDays(end, WINDOW_DAYS * (i + 1)).toISOString(),
        to: subDays(end, WINDOW_DAYS * i).toISOString(),
      }),
    ),
  });
  const saved = useListSavedMeals();
  const removed = useRemovedMeals();
  const all = [...windows, saved];

  const logged = windows.flatMap((w) => w.data?.meals ?? []);
  return {
    logged,
    meals: usualMeals(logged, saved.data?.savedMeals ?? [], removed),
    pending: all.some((q) => q.isPending),
    failed: all.some((q) => q.isError && !q.data),
    refreshing: all.some((q) => q.isRefetching),
    refresh: () => all.forEach((q) => void q.refetch()),
  };
}
