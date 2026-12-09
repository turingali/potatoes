import { addDays, format, isValid, parse, setHours, setMinutes, startOfDay } from 'date-fns';

import type { Meal } from '@/api/generated/model';
import { ItemInputUnit, MealInputMealType } from '@/api/generated/model';

export type MealType = MealInputMealType;
export type Unit = ItemInputUnit;

export const MEAL_TYPES = Object.values(MealInputMealType);
export const UNITS = Object.values(ItemInputUnit);

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

/** Typical time used when logging a meal for a past day. */
const DEFAULT_TIME: Record<MealType, [hour: number, minute: number]> = {
  breakfast: [8, 0],
  lunch: [13, 0],
  dinner: [19, 30],
  snack: [16, 0],
};

/** How much the − / + buttons change the amount, per unit. */
export const AMOUNT_STEP: Record<Unit, number> = {
  g: 10,
  ml: 50,
  cup: 0.5,
  tbsp: 1,
  tsp: 1,
  scoop: 1,
  piece: 1,
  serving: 0.5,
};

/** Menu labels for units. */
export const UNIT_LABELS: Record<Unit, string> = {
  g: 'Grams (g)',
  ml: 'Millilitres (ml)',
  cup: 'Cups',
  tbsp: 'Tablespoons (tbsp)',
  tsp: 'Teaspoons (tsp)',
  scoop: 'Scoops',
  piece: 'Pieces',
  serving: 'Servings',
};

/** Guess the meal from the time of day. */
export function mealTypeForTime(date: Date): MealType {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 15) return 'lunch';
  if (h >= 17 && h < 22) return 'dinner';
  return 'snack';
}

/** When a new entry is logged: now if it's for today, otherwise a typical time on that day. */
export function defaultEatenAt(day: Date, mealType: MealType, now = new Date()): Date {
  if (startOfDay(day).getTime() === startOfDay(now).getTime()) return now;
  const [h, m] = DEFAULT_TIME[mealType];
  return setMinutes(setHours(startOfDay(day), h), m);
}

// ---- Dates in route params (yyyy-MM-dd, local time) ----

const DAY_PARAM_FORMAT = 'yyyy-MM-dd';

export function toDayParam(date: Date): string {
  return format(date, DAY_PARAM_FORMAT);
}

export function fromDayParam(value: string | string[] | undefined): Date | null {
  if (typeof value !== 'string') return null;
  const d = parse(value, DAY_PARAM_FORMAT, new Date());
  return isValid(d) ? startOfDay(d) : null;
}

/** API range for one local day: [start of day, start of next day). */
export function dayRange(day: Date) {
  const from = startOfDay(day);
  return { from: from.toISOString(), to: addDays(from, 1).toISOString() };
}

// ---- Totals & formatting ----

/** Day/period totals from the server-computed per-meal totals. */
export function sumNutrition(meals: Meal[]) {
  const totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, itemsMissingKcal: 0 };
  for (const m of meals) {
    totals.kcal += m.totals.kcal;
    totals.proteinG += m.totals.proteinG;
    totals.carbsG += m.totals.carbsG;
    totals.fatG += m.totals.fatG;
    totals.fiberG += m.totals.fiberG;
    totals.itemsMissingKcal += m.totals.itemsMissingKcal;
  }
  return totals;
}

/** True if at least one item in the meal has a calorie value. */
export function hasAnyKcal(meal: Meal): boolean {
  return meal.totals.itemsMissingKcal < meal.items.length;
}

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export function formatNumber(n: number): string {
  return numberFormat.format(n);
}

const PLURAL_UNITS: Partial<Record<Unit, [string, string]>> = {
  cup: ['cup', 'cups'],
  scoop: ['scoop', 'scoops'],
  piece: ['piece', 'pieces'],
  serving: ['serving', 'servings'],
};

export function formatAmount(amount: number, unit: Unit): string {
  const n = amount === 0.5 ? '½' : formatNumber(amount);
  const plural = PLURAL_UNITS[unit];
  if (plural) return `${n} ${amount > 1 ? plural[1] : plural[0]}`;
  return `${n} ${unit}`;
}

export function formatTime(iso: string | Date): string {
  return format(typeof iso === 'string' ? new Date(iso) : iso, 'h:mm a');
}
