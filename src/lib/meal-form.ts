import { z } from 'zod';

import type { Item, ItemInput, Meal, Recipe, RecipeIngredientInput } from '@/api/generated/model';

import { MEAL_TYPES, UNITS, type MealType, type Unit } from './meals';
import { nutrientSchema, parseNumber, portionOf, rescale, type Portion } from './nutrition';
import type { UsualMeal } from './usual-meals';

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
  /** What amount the nutrition numbers are for; changing the amount scales from it. */
  portion: Portion | null;
  /** We estimated the amount, and nobody has changed it yet. */
  guessed?: boolean;
  /** The amount before it was left blank. The nutrition is still for this much. */
  lastAmount?: { amount: string; unit: Unit };
};

export type ItemField = Exclude<keyof ItemFormValues, 'key' | 'portion' | 'guessed' | 'lastAmount'>;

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
    portion: null,
    ...partial,
  };
}

const NUTRIENT_FIELDS = new Set<ItemField>(['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG']);

/**
 * One field changed. Amount → numbers scale from the portion (same unit only).
 * Any nutrient or the unit → the current numbers become the new portion.
 */
export function updateItem(item: ItemFormValues, field: ItemField, value: string): ItemFormValues {
  if (field === 'amount') {
    const lastAmount = (parseNumber(item.amount) ?? 0) > 0 ? { amount: item.amount, unit: item.unit } : item.lastAmount;
    return { ...item, ...rescale(item.portion, value, item.unit, item), amount: value, guessed: false, lastAmount };
  }
  const next = { ...item, [field]: value };
  if (field === 'unit' || NUTRIENT_FIELDS.has(field)) next.portion = portionOf(next.amount, next.unit, next);
  return next;
}

/** The form without its own bookkeeping, to tell whether anything was changed: typing 15 and then 150 again is no change. */
export const typedIn = (values: MealFormValues) => ({
  ...values,
  items: values.items.map((item) => ({ ...item, guessed: undefined, lastAmount: undefined })),
});

/** When the amount is done being typed: if numbers were entered before the amount, tie them to it now. */
export function settleAmount(item: ItemFormValues): ItemFormValues {
  return item.portion ? item : { ...item, portion: portionOf(item.amount, item.unit, item) };
}

// ---- Validation ----

const toNumber = (s: string) => parseNumber(s) ?? Number.NaN;

const itemSchema = z.object({
  name: z.string().trim().min(1, 'Enter a food name').max(200, 'Keep it under 200 characters'),
  amount: z
    .string()
    .trim()
    .min(1, 'Enter an amount')
    .transform(toNumber)
    .pipe(z.number({ error: 'Enter a number, like 250' }).positive('Must be more than 0')),
  unit: z.enum(UNITS),
  kcal: nutrientSchema('kcal'),
  proteinG: nutrientSchema('proteinG'),
  carbsG: nutrientSchema('carbsG'),
  fatG: nutrientSchema('fatG'),
  fiberG: nutrientSchema('fiberG'),
});

const mealSchema = z.object({
  name: z.string().trim().max(200, 'Keep it under 200 characters'),
  mealType: z.enum(MEAL_TYPES),
  items: z.array(itemSchema).min(1, 'Add at least one food').max(50, 'Up to 50 foods per meal'),
});

/** What a food in a meal counts as when its amount is left blank. Its nutrition stays as typed. */
export const BLANK_AMOUNT = { amount: 1, unit: 'serving' } as const satisfies { amount: number; unit: Unit };

const fillBlankAmount = (item: ItemFormValues): ItemFormValues =>
  item.amount.trim() === '' ? { ...item, unit: BLANK_AMOUNT.unit, amount: String(BLANK_AMOUNT.amount) } : item;

export type ParsedMeal = { name: string; mealType: MealType; items: ItemInput[] };

/**
 * Validate the form. A blank amount means one serving. `requireName` is for saved meals; logged meals fall back to the
 * item names when the meal name is left blank.
 */
export function validateMealForm(values: MealFormValues, { requireName = false } = {}) {
  const result = mealSchema.safeParse({ ...values, items: values.items.map(fillBlankAmount) });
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

export type RecipeFormValues = {
  title: string;
  servings: string;
  items: ItemFormValues[];
  steps: string[];
};

const recipeSchema = z.object({
  title: z.string().trim().min(1, 'Give it a name').max(200, 'Keep it under 200 characters'),
  servings: z
    .string()
    .trim()
    .min(1, 'Enter how many servings')
    .transform(toNumber)
    .pipe(z.number({ error: 'Enter a number, like 4' }).positive('Must be more than 0').max(100, 'Up to 100')),
  items: z.array(itemSchema).min(1, 'Add at least one ingredient').max(50, 'Up to 50 ingredients'),
  steps: z.array(z.string().trim().max(1000, 'Keep each step under 1,000 characters')).max(40, 'Up to 40 steps'),
});

export type ParsedRecipe = { title: string; servings: number; items: RecipeIngredientInput[]; steps: string[] };

const isToTaste = (item: ItemFormValues) => item.amount.trim() === '';

/** The server still needs an amount to scale the nutrition from: the one it had, or else 1. */
const hiddenAmount = ({ lastAmount, unit }: ItemFormValues) => (lastAmount?.unit === unit ? lastAmount.amount : '1');

/**
 * Validate a recipe edit. A blank amount means "to taste", and blank steps are dropped. Error keys
 * match the meal form's.
 */
export function validateRecipeForm(values: RecipeFormValues) {
  const result = recipeSchema.safeParse({
    ...values,
    items: values.items.map((item) => (isToTaste(item) ? { ...item, amount: hiddenAmount(item) } : item)),
  });
  if (result.success) {
    const { steps, items, ...rest } = result.data;
    return {
      data: {
        ...rest,
        items: items.map((item, i) => ({ ...item, toTaste: isToTaste(values.items[i]) })),
        steps: steps.filter(Boolean),
      } satisfies ParsedRecipe,
      errors: {} as FormErrors,
    };
  }
  const errors: FormErrors = {};
  for (const issue of result.error.issues) errors[issue.path.join('.')] ??= issue.message;
  return { data: null, errors };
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

// ---- Conversions ----

export function itemToForm(item: Item | ItemInput): ItemFormValues {
  const str = (v: number | null | undefined) => (v == null ? '' : String(v));
  const form = newItem({
    name: item.name,
    amount: String(item.amount),
    unit: item.unit,
    kcal: str(item.kcal),
    proteinG: str(item.proteinG),
    carbsG: str(item.carbsG),
    fatG: str(item.fatG),
    fiberG: str(item.fiberG),
  });
  return { ...form, portion: portionOf(form.amount, form.unit, form) };
}

export function emptyMealForm(mealType: MealType): MealFormValues {
  return { name: '', mealType, items: [] };
}

export function mealToForm(meal: Pick<Meal, 'name' | 'items' | 'mealType'>): MealFormValues {
  // Single-item meals named after their item: leave the name blank so it keeps following the item.
  const autoNamed = meal.items.length === 1 && meal.items[0].name === meal.name;
  return {
    name: autoNamed ? '' : meal.name,
    mealType: meal.mealType,
    items: meal.items.map(itemToForm),
  };
}

/** A meal eaten before, to log again now. */
export function usualMealToForm(meal: UsualMeal, mealType: MealType): MealFormValues {
  return mealToForm({ ...meal, mealType });
}

export function hasNutrition(item: ItemFormValues): boolean {
  return [item.kcal, item.proteinG, item.carbsG, item.fatG, item.fiberG].some((v) => v.trim() !== '');
}

/** Ingredients scaled by `factor` (amount and nutrition together), e.g. 1/servings for one serving. */
export function scaledItems(items: Item[], factor: number): ItemFormValues[] {
  return items.map((item) => {
    const form = itemToForm(item);
    if (factor === 1) return form;
    // Two decimals keeps "0.25 cup" exact; updateItem scales the numbers from the portion.
    const amount = String(Math.round(item.amount * factor * 100) / 100 || 0.01);
    return settleAmount(updateItem(form, 'amount', amount));
  });
}

/** One serving of a recipe, ready to log. */
export function recipeServingToForm(recipe: Recipe, mealType: MealType): MealFormValues {
  return { name: recipe.title, mealType, items: scaledItems(recipe.ingredients, 1 / recipe.servings) };
}

/** The whole recipe's ingredients, for editing. */
export function recipeToItems(recipe: Recipe): ItemFormValues[] {
  return recipe.ingredients.map((ingredient) =>
    ingredient.toTaste
      ? {
          ...itemToForm(ingredient),
          amount: '',
          portion: null,
          lastAmount: { amount: String(ingredient.amount), unit: ingredient.unit },
        }
      : { ...itemToForm(ingredient), guessed: ingredient.guessed },
  );
}
