import { z } from 'zod';

import type {
  Supplement,
  SupplementCategory,
  SupplementInput,
  SupplementIntake,
} from '@/api/generated/model';
import { SupplementInputDoseUnit } from '@/api/generated/model';
import type { NutritionValues } from '@/components/nutrition-fields';

import { formatNumber } from './meals';

export type DoseUnit = SupplementInputDoseUnit;
export const DOSE_UNITS = Object.values(SupplementInputDoseUnit);

export const DOSE_UNIT_LABELS: Record<DoseUnit, string> = {
  g: 'Grams (g)',
  mg: 'Milligrams (mg)',
  ml: 'Millilitres (ml)',
  scoop: 'Scoops',
  tablet: 'Tablets',
  capsule: 'Capsules',
};

/** How much the − / + buttons change the dose, per unit. */
export const DOSE_STEP: Record<DoseUnit, number> = {
  g: 1,
  mg: 100,
  ml: 5,
  scoop: 0.5,
  tablet: 1,
  capsule: 1,
};

const PLURALS: Partial<Record<DoseUnit, [string, string]>> = {
  scoop: ['scoop', 'scoops'],
  tablet: ['tablet', 'tablets'],
  capsule: ['capsule', 'capsules'],
};

export function formatDose(amount: number, unit: DoseUnit): string {
  const n = amount === 0.5 ? '½' : formatNumber(amount);
  const plural = PLURALS[unit];
  return plural ? `${n} ${amount > 1 ? plural[1] : plural[0]}` : `${n} ${unit}`;
}

/** Nutrition from supplements taken, to add to the day's food totals. */
export function sumIntakes(intakes: SupplementIntake[]) {
  const t = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
  for (const i of intakes) {
    t.kcal += i.kcal ?? 0;
    t.proteinG += i.proteinG ?? 0;
    t.carbsG += i.carbsG ?? 0;
    t.fatG += i.fatG ?? 0;
    t.fiberG += i.fiberG ?? 0;
  }
  return t;
}

// ---- Form ----

export type SupplementFormValues = NutritionValues & {
  category: string;
  brand: string;
  productName: string;
  doseAmount: string;
  doseUnit: DoseUnit;
};

export type SupplementFormField = keyof SupplementFormValues;

const toNumber = (s: string) => Number(s.trim().replace(',', '.'));

const optionalNumber = (int: boolean) =>
  z
    .string()
    .transform((s) => (s.trim() === '' ? null : toNumber(s)))
    .pipe(
      (int
        ? z.number({ error: 'Enter a number' }).int('Use a whole number')
        : z.number({ error: 'Enter a number' })
      )
        .min(0, "Can't be negative")
        .nullable(),
    );

const schema = z.object({
  category: z.string().min(1, 'Choose a type'),
  brand: z.string().trim().min(1, 'Choose or enter a brand').max(100, 'Keep it under 100 characters'),
  productName: z.string().trim().max(100, 'Keep it under 100 characters'),
  doseAmount: z
    .string()
    .trim()
    .min(1, 'Enter a dose')
    .transform(toNumber)
    .pipe(z.number({ error: 'Enter a number, like 5' }).positive('Must be more than 0')),
  doseUnit: z.enum(DOSE_UNITS),
  kcal: optionalNumber(true),
  proteinG: optionalNumber(false),
  carbsG: optionalNumber(false),
  fatG: optionalNumber(false),
  fiberG: optionalNumber(false),
});

export function validateSupplementForm(values: SupplementFormValues) {
  const result = schema.safeParse(values);
  if (!result.success) {
    const errors: Partial<Record<SupplementFormField, string>> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as SupplementFormField;
      errors[key] ??= issue.message;
    }
    return { data: null, errors };
  }
  const { productName, ...rest } = result.data;
  const data: SupplementInput = { ...rest, productName: productName || null };
  return { data, errors: {} as Partial<Record<SupplementFormField, string>> };
}

export function emptySupplementForm(category: SupplementCategory | undefined): SupplementFormValues {
  return {
    category: category?.slug ?? '',
    brand: '',
    productName: '',
    doseAmount: category ? String(category.defaultDose) : '',
    doseUnit: (category?.defaultUnit as DoseUnit | undefined) ?? 'g',
    kcal: '',
    proteinG: '',
    carbsG: '',
    fatG: '',
    fiberG: '',
  };
}

export function supplementToForm(s: Supplement): SupplementFormValues {
  const str = (v: number | null) => (v == null ? '' : String(v));
  return {
    category: s.category,
    brand: s.brand,
    productName: s.productName ?? '',
    doseAmount: String(s.doseAmount),
    doseUnit: s.doseUnit,
    kcal: str(s.kcal),
    proteinG: str(s.proteinG),
    carbsG: str(s.carbsG),
    fatG: str(s.fatG),
    fiberG: str(s.fiberG),
  };
}

/** "120 kcal · 24 g protein" — or null if no nutrition was entered. */
/** True if any nutrition value is set — otherwise taking it adds nothing to the day's totals. */
export function hasSupplementNutrition(s: {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
}): boolean {
  return [s.kcal, s.proteinG, s.carbsG, s.fatG, s.fiberG].some((v) => v != null);
}

export function nutritionSummary(s: {
  kcal: number | null;
  proteinG: number | null;
}): string | null {
  const parts = [
    s.kcal != null ? `${formatNumber(s.kcal)} kcal` : null,
    s.proteinG != null ? `${formatNumber(s.proteinG)} g protein` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
