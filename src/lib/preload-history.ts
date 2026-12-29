import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';

import { monthRange } from './calendar';
import { useToday } from './use-today';

/** Keeps this month ready while the app is open, so History opens with its lists already there. */
export function usePreloadHistory() {
  const range = monthRange(useToday());
  // Only kept warm: nothing here is drawn, so the tabs don't redraw when it arrives.
  const quiet = { query: { notifyOnChangeProps: [] } };
  useListMeals(range, quiet);
  useListSupplementIntakes(range, quiet);
}
