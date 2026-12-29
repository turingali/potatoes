/**
 * The one place nutrition numbers are parsed, added up, scaled and sanity-checked.
 *
 * Conventions (same as the backend):
 * - A food's numbers are for the amount eaten ("Oats, 60 g → 230 kcal"), never per 100 g.
 * - A supplement's numbers are per dose; a check-off copies them, so later edits don't
 *   rewrite past days.
 * - Units are never converted (no "1 ml = 1 g"): numbers only scale within the same unit.
 * - A blank value is unknown, not 0. Blank calories are counted so the UI can say so.
 *
 * Keep this file free of React Native imports: it runs under `node --test` (see nutrition.test.ts).
 */
import { z } from 'zod';

import type { Meal, SupplementIntake, Totals } from '@/api/generated/model';

export type NutrientKey = 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG';
export const NUTRIENT_KEYS: NutrientKey[] = ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG'];

export type Nutrients = Record<NutrientKey, number>;
/** Stored/API values: null means not entered. */
export type MaybeNutrients = Record<NutrientKey, number | null | undefined>;
/** Form values while typing. */
export type NutrientText = Record<NutrientKey, string>;

/** Per food or per supplement dose. Same limits as the API; catches typos like 23000 kcal. */
export const MAX_KCAL = 10000;
export const MAX_GRAMS = 1000;

// ---- Parsing ----

/** Form text → number. Blank or not a number → null. Accepts a comma as decimal point. */
export function parseNumber(text: string): number | null {
  const s = text.trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Usable nutrient value while typing: a number ≥ 0, else null. */
function parseNutrient(text: string): number | null {
  const n = parseNumber(text);
  return n != null && n >= 0 ? n : null;
}

export function parseNutrients(text: NutrientText): MaybeNutrients {
  return {
    kcal: parseNutrient(text.kcal),
    proteinG: parseNutrient(text.proteinG),
    carbsG: parseNutrient(text.carbsG),
    fatG: parseNutrient(text.fatG),
    fiberG: parseNutrient(text.fiberG),
  };
}

/** Validation for one nutrient field. Blank → null; calories are whole numbers. */
export function nutrientSchema(key: NutrientKey) {
  const kcal = key === 'kcal';
  const number = z.number({ error: 'Enter a number' });
  return z
    .string()
    .transform((s) => (s.trim() === '' ? null : Number(s.trim().replace(',', '.'))))
    .pipe(
      (kcal ? number.int('Use a whole number') : number)
        .min(0, "Can't be negative")
        .max(
          kcal ? MAX_KCAL : MAX_GRAMS,
          kcal ? `That’s over ${MAX_KCAL.toLocaleString('en')} kcal — check the number` : `That’s over ${MAX_GRAMS} g — check the number`,
        )
        .nullable(),
    );
}

// ---- Adding up ----

export const zeroNutrients = (): Nutrients => ({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });

function addInto(total: Nutrients, n: MaybeNutrients) {
  for (const k of NUTRIENT_KEYS) total[k] += n[k] ?? 0;
}

const hasAnyMacro = (n: MaybeNutrients) =>
  (n.proteinG ?? 0) > 0 || (n.carbsG ?? 0) > 0 || (n.fatG ?? 0) > 0 || (n.fiberG ?? 0) > 0;

/** True if at least one item in the meal has a calorie value. */
export function mealHasKcal(meal: Pick<Meal, 'items'> & { totals: Totals }): boolean {
  return meal.totals.itemsMissingKcal < meal.items.length;
}

/** Meals' server-computed totals added up (each meal counted once). */
export function sumMeals(meals: Meal[]) {
  const t = { ...zeroNutrients(), itemsMissingKcal: 0 };
  for (const m of meals) {
    addInto(t, m.totals);
    t.itemsMissingKcal += m.totals.itemsMissingKcal;
  }
  return t;
}

/**
 * Supplements taken, added up. `missingKcal` counts doses that add macros but no calories —
 * those would otherwise make the macros and calories disagree without any hint.
 */
export function sumIntakes(intakes: SupplementIntake[]) {
  const t = { ...zeroNutrients(), missingKcal: 0 };
  for (const i of intakes) {
    addInto(t, i);
    if (i.kcal == null && hasAnyMacro(i)) t.missingKcal += 1;
  }
  return t;
}

export type DayTotals = Nutrients & {
  /** Foods without a calorie value. */
  itemsMissingKcal: number;
  /** Supplements taken that add macros but have no calorie value. */
  supplementsMissingKcal: number;
  mealCount: number;
  /** False when nothing logged has calories (show "—" rather than "0 kcal"). */
  hasKcal: boolean;
};

/** Food plus supplements for one period. Every screen's day totals come from here. */
export function dayTotals(meals: Meal[], intakes: SupplementIntake[]): DayTotals {
  const food = sumMeals(meals);
  const supps = sumIntakes(intakes);
  const total = zeroNutrients();
  addInto(total, food);
  addInto(total, supps);
  return {
    ...total,
    itemsMissingKcal: food.itemsMissingKcal,
    supplementsMissingKcal: supps.missingKcal,
    mealCount: meals.length,
    hasKcal: meals.some(mealHasKcal) || intakes.some((i) => i.kcal != null),
  };
}

/** Live totals while editing a meal; ignores fields that aren't valid numbers yet. */
export function formTotals(items: NutrientText[]) {
  const t = { ...zeroNutrients(), missingKcal: 0 };
  for (const it of items) {
    const n = parseNutrients(it);
    if (n.kcal == null) t.missingKcal += 1;
    addInto(t, n);
  }
  return { ...t, kcal: Math.round(t.kcal) };
}

// ---- Serving size ----

/**
 * The amount the nutrition numbers were entered (or last saved) for. Changing the amount in
 * the same unit scales every number from this, so typing 1 → 12 → 120 never drifts.
 */
export type Portion = { amount: number; unit: string; values: MaybeNutrients };

/** Remember the current numbers as being for this amount. Null if the amount isn't valid. */
export function portionOf(amountText: string, unit: string, text: NutrientText): Portion | null {
  const amount = parseNumber(amountText);
  if (amount == null || amount <= 0) return null;
  return { amount, unit, values: parseNutrients(text) };
}

/** kcal to whole numbers, grams to one decimal. */
function formatScaled(key: NutrientKey, v: number): string {
  return String(key === 'kcal' ? Math.round(v) : Math.round(v * 10) / 10);
}

/**
 * Numbers for a new amount. Unchanged when there's no portion, the unit differs (units aren't
 * convertible), the amount isn't valid yet, or a value was never entered.
 */
export function rescale(portion: Portion | null, amountText: string, unit: string, current: NutrientText): NutrientText {
  const amount = parseNumber(amountText);
  if (!portion || portion.unit !== unit || amount == null || amount <= 0) return current;
  const factor = amount / portion.amount;
  const next = { ...current };
  for (const k of NUTRIENT_KEYS) {
    const base = portion.values[k];
    if (base == null) continue;
    next[k] = factor === 1 ? String(base) : formatScaled(k, base * factor);
  }
  return next;
}

// ---- Calories vs. macros ----

export type EnergyCheck =
  | { kind: 'ok' }
  /** Macros entered but no calories. */
  | { kind: 'missing'; estimate: number }
  /** Calories well outside what the macros give. */
  | { kind: 'low' | 'high'; estimate: number };

/**
 * Compare calories with protein/carbs/fat (4/4/9 kcal per g). A check, never a replacement:
 * labels differ on whether carbs include fiber (fiber ≈ 2 kcal/g in the EU, often 0–4 in
 * carbs elsewhere), round per serving, and don't list alcohol or sugar alcohols. So the
 * accepted range spans both conventions, plus 15% (at least 20 kcal) for rounding.
 */
export function checkEnergy(n: MaybeNutrients): EnergyCheck {
  const p = n.proteinG ?? 0;
  const c = n.carbsG ?? 0;
  const f = n.fatG ?? 0;
  const fib = n.fiberG ?? 0;
  const estimate = Math.round(4 * p + 4 * c + 9 * f);
  if (estimate === 0) return { kind: 'ok' };
  if (n.kcal == null) return estimate >= 10 ? { kind: 'missing', estimate } : { kind: 'ok' };

  const min = 4 * p + 4 * Math.max(c - fib, 0) + 9 * f;
  const max = 4 * p + 4 * c + 9 * f + 2 * fib;
  const slack = (v: number) => Math.max(20, v * 0.15);
  if (n.kcal < min - slack(min)) return { kind: 'low', estimate };
  // The rest of the calories may be in a number that was left blank.
  const complete = n.proteinG != null && n.carbsG != null && n.fatG != null;
  if (complete && n.kcal > max + slack(max)) return { kind: 'high', estimate };
  return { kind: 'ok' };
}
