import { useState } from 'react';

import type { SupplementCategory } from '@/api/generated/model';
import { NUTRITION_FIELDS } from '@/components/nutrition-fields';
import { parseNumber, portionOf, rescale, type NutrientKey } from '@/lib/nutrition';
import {
  DOSE_STEP,
  emptySupplementForm,
  validateSupplementForm,
  type DoseUnit,
  type SupplementFormField,
  type SupplementFormValues,
} from '@/lib/supplements';

/**
 * What's typed in the supplement editor, and how the fields affect each other: picking a type
 * fills in its usual dose, and changing the dose scales the nutrition numbers.
 */
export function useSupplementForm(categories: SupplementCategory[], initial: SupplementFormValues, isNew: boolean) {
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<SupplementFormField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [doseEdited, setDoseEdited] = useState(!isNew);
  const [nutritionOpen, setNutritionOpen] = useState(
    initial.category === 'whey' || NUTRITION_FIELDS.some((f) => initial[f].trim() !== ''),
  );

  // The dose the nutrition numbers are for; changing the dose scales them (same unit only).
  const [portion, setPortion] = useState(() => portionOf(initial.doseAmount, initial.doseUnit, initial));

  const category = categories.find((c) => c.slug === values.category);
  const brands = category?.brands ?? [];
  // Typing a brand that isn't in the list (or editing one that isn't) shows the text field.
  const [customBrand, setCustomBrand] = useState(
    () => !!initial.brand && !brands.includes(initial.brand),
  );

  const { data: parsed, errors } = validateSupplementForm(values);
  const visible = (f: SupplementFormField) => (touched[f] || submitted ? errors[f] : undefined);
  const set = <K extends SupplementFormField>(field: K, value: SupplementFormValues[K]) =>
    setValues((v) => ({ ...v, [field]: value }));
  const touch = (f: SupplementFormField) => setTouched((t) => (t[f] ? t : { ...t, [f]: true }));

  const setDose = (text: string) => {
    setValues((v) => ({ ...v, ...rescale(portion, text, v.doseUnit, v), doseAmount: text }));
    setDoseEdited(true);
  };
  const setDoseUnit = (unit: DoseUnit) => {
    setValues((v) => ({ ...v, doseUnit: unit }));
    setPortion(portionOf(values.doseAmount, unit, values));
    setDoseEdited(true);
  };
  const setNutrient = (field: NutrientKey, text: string) => {
    const next = { ...values, [field]: text };
    setValues(next);
    setPortion(portionOf(next.doseAmount, next.doseUnit, next));
  };
  // Numbers entered before the dose: tie them to the dose once it's typed.
  const settleDose = () => {
    if (!portion) setPortion(portionOf(values.doseAmount, values.doseUnit, values));
  };

  const pickCategory = (c: SupplementCategory) => {
    const next = { ...values, category: c.slug };
    // Keep a brand that also exists in the new type's list; otherwise clear it.
    if (!customBrand && !c.brands.includes(values.brand)) next.brand = '';
    // New supplements follow the type's usual dose until you change it.
    if (!doseEdited) {
      const defaults = emptySupplementForm(c);
      next.doseAmount = defaults.doseAmount;
      next.doseUnit = defaults.doseUnit;
      setPortion(portionOf(next.doseAmount, next.doseUnit, next));
    }
    setValues(next);
    if (c.brands.length === 0) setCustomBrand(true);
    if (c.slug === 'whey') setNutritionOpen(true);
  };

  /** A brand from the list, or null for "Other", which opens the text field. */
  const pickBrand = (b: string | null) => {
    if (b === null) {
      setCustomBrand(true);
      set('brand', '');
    } else {
      setCustomBrand(false);
      set('brand', b);
      touch('brand');
    }
  };

  const step = DOSE_STEP[values.doseUnit];
  const dose = parseNumber(values.doseAmount) ?? Number.NaN;
  const stepDose = (dir: 1 | -1) => {
    const base = Number.isFinite(dose) ? dose : 0;
    const next = Math.round((base + dir * step) * 100) / 100;
    if (next > 0) {
      const from = portion ?? portionOf(values.doseAmount, values.doseUnit, values);
      if (!portion) setPortion(from);
      setValues((v) => ({ ...v, ...rescale(from, String(next), v.doseUnit, v), doseAmount: String(next) }));
      setDoseEdited(true);
      touch('doseAmount');
    }
  };

  /** Turns on every error message; if one is in the nutrition numbers, opens that section. */
  const showErrors = () => {
    setSubmitted(true);
    if (NUTRITION_FIELDS.some((f) => errors[f])) setNutritionOpen(true);
  };

  return {
    values,
    parsed,
    visible,
    set,
    touch,
    category,
    brands,
    customBrand,
    pickCategory,
    pickBrand,
    dose,
    step,
    setDose,
    setDoseUnit,
    stepDose,
    settleDose,
    setNutrient,
    nutritionOpen,
    setNutritionOpen,
    showErrors,
  };
}
