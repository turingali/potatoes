import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import type { RemovedMeals, UsualMeal } from './usual-meals';

/** Meals taken off Saved, kept on this phone. The log itself never changes. */
const file = () => new File(Paths.document, 'removed-meals.json');

let removed = read();
const listeners = new Set<() => void>();

function read(): RemovedMeals {
  try {
    const f = file();
    return f.exists ? (JSON.parse(f.textSync()) as RemovedMeals) : {};
  } catch (e) {
    console.warn('Could not read removed meals', e);
    return {};
  }
}

function set(next: RemovedMeals) {
  removed = next;
  listeners.forEach((l) => l());
  try {
    file().writeSync(JSON.stringify(next));
  } catch (e) {
    // They only come back the next time the app opens.
    console.warn('Could not keep removed meals', e);
  }
}

export function useRemovedMeals(): RemovedMeals {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => removed,
    () => removed,
  );
}

/** Takes a meal off the list until it's logged again. */
export function removeUsualMeal(meal: UsualMeal) {
  set({ ...removed, [meal.key]: meal.newest });
}

/** On signing out, so the next person's list starts whole. */
export function forgetRemovedMeals() {
  set({});
}
