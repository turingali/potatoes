import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import {
  getGetSupplementQueryKey,
  useCreateSupplement,
  useDeleteSupplement,
  useUpdateSupplement,
} from '@/api/generated/endpoints';
import type { Supplement, SupplementCategory } from '@/api/generated/model';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { parseNumber, portionOf, rescale, type NutrientKey } from '@/lib/nutrition';
import { SUPPLEMENT_INTAKES_KEY, SUPPLEMENTS_LIST_KEY } from '@/lib/query-client';
import {
  DOSE_STEP,
  DOSE_UNIT_LABELS,
  DOSE_UNITS,
  emptySupplementForm,
  validateSupplementForm,
  type DoseUnit,
  type SupplementFormField,
  type SupplementFormValues,
} from '@/lib/supplements';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip } from './chip';
import { showAlert } from './dialog';
import { Dropdown } from './dropdown';
import { Icon } from './icon';
import { NUTRITION_FIELDS, NutritionFields } from './nutrition-fields';
import { SheetFrame } from './sheet-frame';
import { TextField } from './text-field';

type Props = {
  categories: SupplementCategory[];
  initial: SupplementFormValues;
  /** The supplement being edited; absent when adding a new one. */
  supplement?: Supplement;
};

const OTHER_BRAND = '__other__';

export function SupplementEditor({ categories, initial, supplement }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<SupplementFormField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [doseEdited, setDoseEdited] = useState(!!supplement);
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

  const createSupplement = useCreateSupplement();
  const updateSupplement = useUpdateSupplement();
  const deleteSupplement = useDeleteSupplement();
  const saving = createSupplement.isPending || updateSupplement.isPending;
  const error = createSupplement.error ?? updateSupplement.error ?? deleteSupplement.error;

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

  const pickBrand = (b: string) => {
    if (b === OTHER_BRAND) {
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

  const save = async () => {
    setSubmitted(true);
    if (!parsed) {
      if (NUTRITION_FIELDS.some((f) => errors[f])) setNutritionOpen(true);
      return;
    }
    try {
      if (supplement) {
        const updated = await updateSupplement.mutateAsync({ id: supplement.id, data: parsed });
        queryClient.setQueryData(getGetSupplementQueryKey(supplement.id), updated);
      } else {
        await createSupplement.mutateAsync({ data: parsed });
      }
      queryClient.invalidateQueries({ queryKey: SUPPLEMENTS_LIST_KEY });
      // Saving nutrition also fills it into earlier check-offs that had none, so day totals change.
      queryClient.invalidateQueries({ queryKey: SUPPLEMENT_INTAKES_KEY });
      router.back();
    } catch {
      // Shown in the footer.
    }
  };

  const confirmRemove = () => {
    if (!supplement) return;
    showAlert(
      `Remove ${supplement.displayName}?`,
      'It won’t show up for daily check-off anymore. Days you already took it stay in your history.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Remove supplement',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteSupplement.mutateAsync({ id: supplement.id });
              queryClient.removeQueries({ queryKey: getGetSupplementQueryKey(supplement.id) });
              queryClient.invalidateQueries({ queryKey: SUPPLEMENTS_LIST_KEY });
              router.back();
            } catch {
              // Shown in the footer.
            }
          },
        },
      ],
    );
  };

  const footer = (
    <>
      {error ? (
        <View style={styles.errorBanner} accessibilityLiveRegion="polite">
          <AppText variant="label" color="danger">
            {deleteSupplement.error ? 'Couldn’t remove' : 'Couldn’t save'}
          </AppText>
          <AppText variant="caption" color="danger">
            {describeError(error)}
          </AppText>
        </View>
      ) : null}
      <Button
        label={supplement ? 'Save changes' : 'Add supplement'}
        onPress={save}
        loading={saving}
        disabled={deleteSupplement.isPending}
      />
    </>
  );

  return (
    <SheetFrame title={supplement ? 'Edit supplement' : 'Add supplement'} footer={footer}>
      <View style={styles.section}>
        <AppText variant="label" color="textSecondary">
          Type
        </AppText>
        <View style={styles.chips}>
          {categories.map((c) => (
            <Chip
              key={c.slug}
              label={c.name}
              selected={values.category === c.slug}
              onPress={() => pickCategory(c)}
            />
          ))}
        </View>
        {visible('category') ? (
          <AppText variant="caption" color="danger">
            {visible('category')}
          </AppText>
        ) : null}
      </View>

      {category ? (
        <View style={styles.section}>
          <AppText variant="label" color="textSecondary">
            Brand
          </AppText>
          {brands.length > 0 ? (
            <View style={styles.chips}>
              {brands.map((b) => (
                <Chip
                  key={b}
                  label={b}
                  selected={!customBrand && values.brand === b}
                  onPress={() => pickBrand(b)}
                />
              ))}
              <Chip
                label="Other"
                accessibilityLabel="Other brand"
                selected={customBrand}
                onPress={() => pickBrand(OTHER_BRAND)}
              />
            </View>
          ) : null}
          {customBrand || brands.length === 0 ? (
            <TextField
              label="Brand name"
              value={values.brand}
              onChangeText={(t) => set('brand', t)}
              onBlur={() => touch('brand')}
              error={visible('brand')}
              placeholder="e.g. Nutrabay"
              autoCapitalize="words"
              autoFocus={brands.length > 0}
              maxLength={100}
            />
          ) : visible('brand') ? (
            <AppText variant="caption" color="danger">
              {visible('brand')}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {category ? (
        <>
          <TextField
            label="Product name (optional)"
            value={values.productName}
            onChangeText={(t) => set('productName', t)}
            onBlur={() => touch('productName')}
            error={visible('productName')}
            placeholder={category.slug === 'whey' ? 'e.g. Raw Whey Isolate' : 'e.g. Monohydrate'}
            autoCapitalize="words"
            maxLength={100}
          />

          <View style={styles.doseRow}>
            <View style={styles.flex}>
              <TextField
                label="Daily dose"
                value={values.doseAmount}
                onChangeText={setDose}
                onBlur={() => {
                  touch('doseAmount');
                  settleDose();
                }}
                error={visible('doseAmount')}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.doseControls}>
              <Dropdown<DoseUnit>
                value={values.doseUnit}
                triggerLabel={values.doseUnit}
                options={DOSE_UNITS.map((u) => ({ value: u, label: DOSE_UNIT_LABELS[u] }))}
                onChange={setDoseUnit}
                accessibilityLabel="Dose unit"
                variant="field"
              />
              <RoundButton
                icon="minus"
                label={`Decrease by ${formatNumber(step)} ${values.doseUnit}`}
                onPress={() => stepDose(-1)}
                disabled={!Number.isFinite(dose) || dose - step <= 0}
              />
              <RoundButton
                icon="add"
                label={`Increase by ${formatNumber(step)} ${values.doseUnit}`}
                onPress={() => stepDose(1)}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Pressable
              onPress={() => setNutritionOpen((o) => !o)}
              accessibilityRole="button"
              accessibilityState={{ expanded: nutritionOpen }}
              style={styles.toggle}>
              <View style={styles.flex}>
                <AppText variant="label">Nutrition per dose</AppText>
                <AppText variant="caption" color="textSecondary">
                  Optional — counts toward your daily totals when you take it
                </AppText>
              </View>
              <View style={{ transform: [{ rotate: nutritionOpen ? '90deg' : '0deg' }] }}>
                <Icon name="chevronRight" size={14} color="textSecondary" />
              </View>
            </Pressable>
            {nutritionOpen ? (
              <NutritionFields
                values={values}
                onChange={setNutrient}
                onBlur={touch}
                errorFor={visible}
              />
            ) : null}
          </View>
        </>
      ) : null}

      {supplement ? (
        <View style={styles.removeRow}>
          <Button
            label="Remove supplement"
            variant="danger"
            icon="trash"
            compact
            onPress={confirmRemove}
            loading={deleteSupplement.isPending}
            disabled={saving}
          />
        </View>
      ) : null}
    </SheetFrame>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'add' | 'minus';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.roundButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Icon name={icon} size={18} color="textSecondary" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  section: {
    gap: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  doseRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  doseControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 48,
  },
  roundButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.border,
  },
  disabled: {
    opacity: 0.4,
  },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
  },
  removeRow: {
    alignItems: 'flex-start',
  },
  errorBanner: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
});
