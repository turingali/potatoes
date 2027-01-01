import { startOfDay } from 'date-fns';

import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import { dayRange } from '@/lib/meals';
import { dayToShare } from '@/lib/share-dish';

/** The whole day for its card. Null until it has loaded, and for a day with too few photos. */
export function useDayToShare(day: Date | undefined) {
  const range = dayRange(startOfDay(day ?? new Date()));
  const meals = useListMeals(range, { query: { enabled: !!day } });
  const intakes = useListSupplementIntakes(range, { query: { enabled: !!day } });
  return day && meals.data && intakes.data ? dayToShare(day, meals.data.meals, intakes.data.intakes) : null;
}
