import type { Item, Meal, Photo, SavedMeal, Totals } from '@/api/generated/model';

/** A meal to log again: one eaten before, or one saved without having been logged yet. */
export type UsualMeal = {
  key: string;
  name: string;
  items: Item[];
  totals: Totals;
  /** From the last time it had one. */
  photo: Photo | null;
  /** The saved meal of this name, if any. Its photo may be kept on this phone. */
  savedId: string | null;
  /** How often it was logged. 0 for a saved meal that hasn't been. */
  times: number;
};

const keyOf = (name: string) => name.trim().toLowerCase();

/**
 * Every meal once, by name, with the numbers from the last time. The ones eaten most come first,
 * then the newest, then saved meals that were never logged.
 */
export function usualMeals(logged: Meal[], saved: SavedMeal[]): UsualMeal[] {
  const meals = new Map<string, UsualMeal>();
  for (const meal of [...logged].sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt))) {
    const known = meals.get(keyOf(meal.name));
    if (known) {
      known.times += 1;
      known.photo ??= meal.photo ?? null;
    } else {
      const { name, items, totals, photo } = meal;
      meals.set(keyOf(name), { key: keyOf(name), name: name.trim(), items, totals, photo: photo ?? null, savedId: null, times: 1 });
    }
  }
  for (const { id, name, items, totals } of saved) {
    const known = meals.get(keyOf(name));
    if (known) known.savedId ??= id;
    else meals.set(keyOf(name), { key: keyOf(name), name: name.trim(), items, totals, photo: null, savedId: id, times: 0 });
  }
  return [...meals.values()].sort((a, b) => b.times - a.times);
}

/** Those with a word that starts with what's typed so far. All of them while nothing is. */
export function matchNames<T extends { name: string }>(list: T[], typed: string): T[] {
  const start = keyOf(typed);
  return list.filter((one) => ` ${keyOf(one.name)}`.includes(` ${start}`));
}
