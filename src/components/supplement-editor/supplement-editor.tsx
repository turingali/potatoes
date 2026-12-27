import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  getGetSupplementQueryKey,
  useCreateSupplement,
  useDeleteSupplement,
  useUpdateSupplement,
} from '@/api/generated/endpoints';
import type { Supplement, SupplementCategory } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { showAlert } from '@/components/dialog';
import { Dropdown } from '@/components/dropdown';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { NutritionFields } from '@/components/nutrition-fields';
import { SheetFrame } from '@/components/sheet-frame';
import { TextField } from '@/components/text-field';
import { radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { SUPPLEMENT_INTAKES_KEY, SUPPLEMENTS_LIST_KEY } from '@/lib/query-client';
import {
  DOSE_UNIT_LABELS,
  DOSE_UNITS,
  type DoseUnit,
  type SupplementFormValues,
} from '@/lib/supplements';
import { themedStyles } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

import { useSupplementForm } from './use-supplement-form';

type Props = {
  categories: SupplementCategory[];
  initial: SupplementFormValues;
  /** The supplement being edited; absent when adding a new one. */
  supplement?: Supplement;
};

export function SupplementEditor({ categories, initial, supplement }: Props) {
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();

  const form = useSupplementForm(categories, initial, !supplement);
  const { values, parsed, visible, set, touch, category, brands, customBrand, dose, step, nutritionOpen } = form;

  const createSupplement = useCreateSupplement();
  const updateSupplement = useUpdateSupplement();
  const deleteSupplement = useDeleteSupplement();
  const saving = createSupplement.isPending || updateSupplement.isPending;
  const error = createSupplement.error ?? updateSupplement.error ?? deleteSupplement.error;

  const allowClosing = useConfirmDiscard(values, saving || deleteSupplement.isPending);

  const save = async () => {
    form.showErrors();
    if (!parsed) return;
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
      allowClosing();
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
              allowClosing();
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
        <ErrorBanner title={deleteSupplement.error ? 'Couldn’t remove' : 'Couldn’t save'} error={error} />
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
              onPress={() => form.pickCategory(c)}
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
                  onPress={() => form.pickBrand(b)}
                />
              ))}
              <Chip
                label="Other"
                accessibilityLabel="Other brand"
                selected={customBrand}
                onPress={() => form.pickBrand(null)}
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
                onChangeText={form.setDose}
                onBlur={() => {
                  touch('doseAmount');
                  form.settleDose();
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
                onChange={form.setDoseUnit}
                accessibilityLabel="Dose unit"
                variant="field"
              />
              <RoundButton
                icon="minus"
                label={`Decrease by ${formatNumber(step)} ${values.doseUnit}`}
                onPress={() => form.stepDose(-1)}
                disabled={!Number.isFinite(dose) || dose - step <= 0}
              />
              <RoundButton
                icon="add"
                label={`Increase by ${formatNumber(step)} ${values.doseUnit}`}
                onPress={() => form.stepDose(1)}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Pressable
              onPress={() => form.setNutritionOpen((o) => !o)}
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
                onChange={form.setNutrient}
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
  const styles = useStyles();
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

const useStyles = themedStyles((colors) => ({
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
}));
