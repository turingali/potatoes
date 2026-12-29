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
  /** When its newest entry was made. */
  newest: number;
};

/** Meals taken off the list, by key, with what `newest` was then. A newer entry brings one back. */
export type RemovedMeals = Record<string, number>;

const keyOf = (name: string) => name.trim().toLowerCase();

/**
 * Every meal once, by name, with the numbers from the last time. The ones eaten most come first,
 * then the newest, then saved meals that were never logged.
 */
export function usualMeals(logged: Meal[], saved: SavedMeal[], removed: RemovedMeals = {}): UsualMeal[] {
  const meals = new Map<string, UsualMeal>();
  for (const meal of [...logged].sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt))) {
    const known = meals.get(keyOf(meal.name));
    const newest = Date.parse(meal.createdAt);
    if (known) {
      known.times += 1;
      known.newest = Math.max(known.newest, newest);
      known.photo ??= meal.photo ?? null;
    } else {
      const { name, items, totals, photo } = meal;
      meals.set(keyOf(name), { key: keyOf(name), name: name.trim(), items, totals, photo: photo ?? null, savedId: null, times: 1, newest });
    }
  }
  for (const { id, name, items, totals, createdAt } of saved) {
    const known = meals.get(keyOf(name));
    const newest = Date.parse(createdAt);
    if (known) {
      known.savedId ??= id;
      known.newest = Math.max(known.newest, newest);
    } else meals.set(keyOf(name), { key: keyOf(name), name: name.trim(), items, totals, photo: null, savedId: id, times: 0, newest });
  }
  return [...meals.values()]
    .filter((m) => !(m.key in removed && m.newest <= removed[m.key]))
    .sort((a, b) => b.times - a.times);
}

/** Those with a word that starts with what's typed so far. All of them while nothing is. */
export function matchNames<T extends { name: string }>(list: T[], typed: string): T[] {
  const start = keyOf(typed);
  return list.filter((one) => ` ${keyOf(one.name)}`.includes(` ${start}`));
}

/** The same meals in the order of these keys. Ones that aren't among them come last. */
export function inOrder(meals: UsualMeal[], keys: string[]): UsualMeal[] {
  const place = new Map(keys.map((key, i) => [key, i]));
  return [...meals].sort((a, b) => (place.get(a.key) ?? keys.length) - (place.get(b.key) ?? keys.length));
}
