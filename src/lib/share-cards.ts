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

/** The few numbers for a card without room for all of them. */
export function mainNumbers(n: ShareNumbers): { value: number; label: 'kcal' | 'protein' | 'fiber' }[] {
  return [
    { value: n.kcal, label: 'kcal' as const },
    { value: Math.round(n.proteinG), label: 'protein' as const },
    { value: Math.round(n.fiberG), label: 'fiber' as const },
  ].filter(({ value }) => value > 0);
}

/** The first ingredients, and how many more there are when they don't all fit. */
export function ingredientLines(ingredients: string[], room: number): { shown: string[]; more: number } {
  if (ingredients.length <= room) return { shown: ingredients, more: 0 };
  return { shown: ingredients.slice(0, room - 1), more: ingredients.length - room + 1 };
}
