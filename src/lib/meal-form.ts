import { z } from 'zod';

import type { Item, ItemInput, Meal, SavedMeal } from '@/api/generated/model';

import { MEAL_TYPES, UNITS, type MealType, type Unit } from './meals';

/** One item while editing — numbers stay strings while typing. `key` is a stable React key. */
export type ItemFormValues = {
  key: string;
  name: string;
  amount: string;
  unit: Unit;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fiberG: string;
};

export type ItemField = Exclude<keyof ItemFormValues, 'key'>;

export type MealFormValues = {
  name: string;
  mealType: MealType;
  items: ItemFormValues[];
};

/** Error keys: "name", "items", or "items.<index>.<field>". */
export type FormErrors = Record<string, string>;

export const itemErrorKey = (index: number, field: ItemField) => `items.${index}.${field}`;

let nextKey = 0;
export function newItem(partial: Partial<ItemFormValues> = {}): ItemFormValues {
  return {
    key: `item-${nextKey++}`,
    name: '',
    amount: '',
    unit: 'g',
    kcal: '',
    proteinG: '',
    carbsG: '',
    fatG: '',
    fiberG: '',
    ...partial,
  };
}

// ---- Validation ----

const toNumber = (s: string) => Number(s.trim().replace(',', '.'));

const optionalNumber = (int: boolean) =>
  z
    .string()
    .transform((s) => (s.trim() === '' ? null : toNumber(s)))
    .pipe(
      (int ? z.number({ error: 'Enter a number' }).int('Use a whole number') : z.number({ error: 'Enter a number' }))
        .min(0, "Can't be negative")
        .nullable(),
    );

const itemSchema = z.object({
  name: z.string().trim().min(1, 'Enter a food name').max(200, 'Keep it under 200 characters'),
  amount: z
    .string()
    .trim()
    .min(1, 'Enter an amount')
    .transform(toNumber)
    .pipe(z.number({ error: 'Enter a number, like 250' }).positive('Must be more than 0')),
  unit: z.enum(UNITS),
  kcal: optionalNumber(true),
  proteinG: optionalNumber(false),
  carbsG: optionalNumber(false),
  fatG: optionalNumber(false),
  fiberG: optionalNumber(false),
});

const mealSchema = z.object({
  name: z.string().trim().max(200, 'Keep it under 200 characters'),
  mealType: z.enum(MEAL_TYPES),
  items: z.array(itemSchema).min(1, 'Add at least one food').max(50, 'Up to 50 foods per meal'),
});

export type ParsedMeal = { name: string; mealType: MealType; items: ItemInput[] };

/**
 * Validate the form. `requireName` is for saved meals; logged meals fall back to the
 * item names when the meal name is left blank.
 */
export function validateMealForm(values: MealFormValues, { requireName = false } = {}) {
  const result = mealSchema.safeParse(values);
  const errors: FormErrors = {};

  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = issue.path.join('.');
      errors[key] ??= issue.message;
    }
  }
  if (requireName && values.name.trim() === '') {
    errors.name ??= 'Give it a name, like "Oat meal"';
  }
  if (!result.success || Object.keys(errors).length > 0) return { data: null, errors };

  const { items, mealType } = result.data;
  return {
    data: { name: result.data.name || defaultMealName(items), mealType, items } satisfies ParsedMeal,
    errors,
  };
}

/** "Banana" for one item; "Oats, Milk & Whey protein" for several. */
export function defaultMealName(items: { name: string }[]): string {
  const names = items.map((i) => i.name.trim()).filter(Boolean);
  const joined =
    names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;
  return joined.slice(0, 200);
}

/** Index of the first item that has an error, or -1. */
export function firstInvalidItem(errors: FormErrors): number {
  const indexes = Object.keys(errors)
    .map((k) => /^items\.(\d+)\./.exec(k)?.[1])
    .filter((i): i is string => i != null)
    .map(Number);
  return indexes.length ? Math.min(...indexes) : -1;
}

// ---- Live totals while typing (ignores fields that aren't valid numbers yet) ----

export function liveTotals(items: ItemFormValues[]) {
  const n = (s: string) => {
    const v = toNumber(s);
    return s.trim() !== '' && Number.isFinite(v) && v >= 0 ? v : null;
  };
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let missingKcal = 0;
  for (const it of items) {
    const k = n(it.kcal);
    if (k == null) missingKcal++;
    else kcal += k;
    proteinG += n(it.proteinG) ?? 0;
    carbsG += n(it.carbsG) ?? 0;
    fatG += n(it.fatG) ?? 0;
    fiberG += n(it.fiberG) ?? 0;
  }
  return { kcal: Math.round(kcal), proteinG, carbsG, fatG, fiberG, missingKcal };
}

// ---- Conversions ----

function itemToForm(item: Item | ItemInput): ItemFormValues {
  const str = (v: number | null | undefined) => (v == null ? '' : String(v));
  return newItem({
    name: item.name,
    amount: String(item.amount),
    unit: item.unit,
    kcal: str(item.kcal),
    proteinG: str(item.proteinG),
    carbsG: str(item.carbsG),
    fatG: str(item.fatG),
    fiberG: str(item.fiberG),
  });
}

export function emptyMealForm(mealType: MealType): MealFormValues {
  return { name: '', mealType, items: [newItem()] };
}

export function mealToForm(meal: Meal): MealFormValues {
  // Single-item meals named after their item: leave the name blank so it keeps following the item.
  const autoNamed = meal.items.length === 1 && meal.items[0].name === meal.name;
  return {
    name: autoNamed ? '' : meal.name,
    mealType: meal.mealType,
    items: meal.items.map(itemToForm),
  };
}

export function savedMealToForm(saved: SavedMeal, mealType: MealType): MealFormValues {
  return { name: saved.name, mealType, items: saved.items.map(itemToForm) };
}

export function hasNutrition(item: ItemFormValues): boolean {
  return [item.kcal, item.proteinG, item.carbsG, item.fatG, item.fiberG].some((v) => v.trim() !== '');
}
