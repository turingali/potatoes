import type { Meal, Photo } from '@/api/generated/model';

export type ShareNumbers = { kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };

/** Null when nothing is known, so a card leaves the numbers out instead of showing zeros. */
export function knownNumbers(n: ShareNumbers): ShareNumbers | null {
  const { kcal, proteinG, carbsG, fatG, fiberG } = n;
  return kcal > 0 || proteinG > 0 || carbsG > 0 || fatG > 0 || fiberG > 0
    ? { kcal: Math.round(kcal), proteinG, carbsG, fatG, fiberG }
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

/** The first ingredients, and how many more there are when they don't all fit. */
export function ingredientLines(ingredients: string[], room: number): { shown: string[]; more: number } {
  if (ingredients.length <= room) return { shown: ingredients, more: 0 };
  return { shown: ingredients.slice(0, room - 1), more: ingredients.length - room + 1 };
}
