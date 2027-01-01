import type { Meal, Photo } from '@/api/generated/model';

export type ShareNumbers = {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** Some foods have no calories yet, so there are at least this many. */
  partial?: boolean;
};

/** Null when nothing is known, so a card leaves the numbers out instead of showing zeros. */
export function knownNumbers(n: ShareNumbers): ShareNumbers | null {
  const { kcal, proteinG, carbsG, fatG, fiberG, partial } = n;
  return [kcal, proteinG, carbsG, fatG, fiberG].some((value) => Math.round(value) > 0)
    ? { kcal: Math.round(kcal), proteinG, carbsG, fatG, fiberG, partial }
    : null;
}

const DAY_PHOTOS = 4;

/** The day's meals that have a photo, in the order they were eaten; the biggest four if there are more. */
export function dayMealsToShow(meals: Meal[]): (Meal & { photo: Photo })[] {
  return meals
    .filter((m): m is Meal & { photo: Photo } => !!m.photo)
    .sort((a, b) => b.totals.kcal - a.totals.kcal)
    .slice(0, DAY_PHOTOS)
    .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
}
