import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import type { ItemField, ItemFormValues } from '@/lib/meal-form';
import { AMOUNT_STEP, formatAmount, formatNumber, UNIT_LABELS, UNITS, type Unit } from '@/lib/meals';
import { checkEnergy, parseNutrients, parseNumber } from '@/lib/nutrition';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Dropdown } from './dropdown';
import { Icon, type IconName } from './icon';
import { MacroLine, macroA11y } from './macro-line';
import { NutritionFields } from './nutrition-fields';
import { TextField } from './text-field';

type Props = {
  item: ItemFormValues;
  expanded: boolean;
  onExpand: () => void;
  onCollapse: () => void;
  onChange: (field: ItemField, value: string) => void;
  onBlur: (field: ItemField) => void;
  /** Visible error for a field (already filtered by touched/submitted). */
  errorFor: (field: ItemField) => string | undefined;
  /** Hidden when this is the only food. */
  onRemove?: () => void;
  autoFocus?: boolean;
  /** Colour of this food in the meal's "Made of" bar. */
  swatch?: string;
  pill?: { width: number; alternate: boolean };
};

const FIELDS: ItemField[] = ['name', 'amount', 'unit', 'kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG'];
const NUTRITION: ItemField[] = ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG'];

/** One food in the meal, as its own card: what it is, how much, and what's in it. */
export function FoodRow({
  item,
  expanded,
  onExpand,
  onCollapse,
  onChange,
  onBlur,
  errorFor,
  onRemove,
  autoFocus,
  swatch,
  pill,
}: Props) {
  const styles = useStyles();
  const colors = useColors();
  const name = item.name.trim();
  const hasError = FIELDS.some((f) => errorFor(f));
  const amount = parseAmount(item.amount);
  const amountText = amount != null ? formatAmount(amount, item.unit) : null;
  const hasNutrition = NUTRITION.some((f) => item[f].trim() !== '');
  const energy = checkEnergy(parseNutrients(item));
  const grams = {
    proteinG: num(item.proteinG),
    carbsG: num(item.carbsG),
    fatG: num(item.fatG),
    fiberG: num(item.fiberG),
  };

  if (!expanded) {
    return (
      <Pressable
        onPress={onExpand}
        accessibilityRole="button"
        accessibilityLabel={[
          name || 'Unnamed food',
          amountText,
          item.kcal.trim() ? `${item.kcal} calories` : null,
          hasNutrition ? macroA11y(grams) : 'no nutrition added',
          energy.kind === 'missing' ? 'no calories yet' : energy.kind !== 'ok' ? 'calories don’t match the macros' : null,
          hasError ? 'needs attention' : null,
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityHint="Opens this food to edit"
        style={({ pressed }) => [
          styles.card,
          pill && styles.pill,
          pill && {
            width: `${pill.width}%`,
            backgroundColor: pill.alternate ? colors.surface : colors.surfaceMuted,
          },
          hasError && styles.cardError,
          pressed && styles.pressed,
        ]}>
        {pill ? (
          <View style={styles.topLine}>
            <View style={styles.flex}>
              <AppText style={styles.foodName} numberOfLines={1}>{name || 'Unnamed food'}</AppText>
              <AppText variant="caption">{amountText ?? 'Add amount'}</AppText>
            </View>
            <AppText style={styles.calories} numberOfLines={1} adjustsFontSizeToFit>
              {item.kcal.trim() ? formatNumber(num(item.kcal)) : '—'}
            </AppText>
          </View>
        ) : (
          <View style={styles.topLine}>
            {swatch ? <View style={[styles.swatch, { backgroundColor: swatch }]} /> : null}
            <AppText variant="label" color={name ? 'text' : 'textTertiary'} numberOfLines={1} style={styles.flex}>
              {name || 'Unnamed food'}
            </AppText>
            <AppText variant="label" color="textSecondary" tabular>
              {amountText ?? 'Add amount'}
            </AppText>
            <Icon name="edit" size={14} color="textTertiary" />
          </View>
        )}
        {hasError ? (
          <AppText variant="caption" color="danger">
            Needs attention — tap to fix
          </AppText>
        ) : hasNutrition ? (
          <View style={styles.nutritionLine}>
            {!pill ? (
              <>
                <AppText variant="caption" tabular>
                  {item.kcal.trim() ? `${formatNumber(num(item.kcal))} kcal` : '— kcal'}
                </AppText>
                <MacroLine grams={grams} />
              </>
            ) : null}
            {energy.kind !== 'ok' ? (
              <AppText variant="caption" color="danger">
                {energy.kind === 'missing' ? 'No calories yet' : 'Calories don’t match the macros'} · tap to check
              </AppText>
            ) : null}
          </View>
        ) : (
          <AppText variant="caption" color="textTertiary">
            No nutrition yet · tap to add calories, protein, carbs, fat, fiber
          </AppText>
        )}
      </Pressable>
    );
  }

  const step = AMOUNT_STEP[item.unit];
  const stepBy = (dir: 1 | -1) => {
    const next = Math.round(((amount ?? 0) + dir * step) * 100) / 100;
    if (next > 0) {
      // Settle the typed amount first, so nutrition scales from it.
      onBlur('amount');
      onChange('amount', String(next));
      onBlur('amount');
    }
  };

  return (
    <View style={[styles.card, styles.cardOpen, pill && styles.roundedEditor]}>
      <View style={styles.nameRow}>
        <TextField
          label="Food"
          value={item.name}
          onChangeText={(t) => onChange('name', t)}
          onBlur={() => onBlur('name')}
          error={errorFor('name')}
          placeholder="e.g. Oats"
          autoFocus={autoFocus}
          autoCapitalize="sentences"
          maxLength={200}
        />
        {onRemove ? (
          <RoundButton
            icon="trash"
            label={`Remove ${name || 'this food'}`}
            onPress={onRemove}
            style={styles.removeButton}
          />
        ) : null}
      </View>

      <View style={styles.amountRow}>
        <View style={styles.flex}>
          <TextField
            label="Amount"
            value={item.amount}
            onChangeText={(t) => onChange('amount', t)}
            onBlur={() => onBlur('amount')}
            error={errorFor('amount')}
            placeholder="e.g. 60"
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.amountControls}>
          <Dropdown<Unit>
            value={item.unit}
            triggerLabel={item.unit}
            options={UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
            onChange={(u) => onChange('unit', u)}
            accessibilityLabel="Unit"
            variant="field"
          />
          <RoundButton
            icon="minus"
            label={`Decrease by ${formatNumber(step)} ${item.unit}`}
            onPress={() => stepBy(-1)}
            disabled={amount == null || amount - step <= 0}
          />
          <RoundButton
            icon="add"
            label={`Increase by ${formatNumber(step)} ${item.unit}`}
            onPress={() => stepBy(1)}
          />
        </View>
      </View>

      <View style={styles.nutrition}>
        <View>
          <AppText variant="label">
            What’s in {amountText ? amountText : 'it'}
            {name ? ` of ${name.toLowerCase()}` : ''}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            From the label, for this amount. Leave blank if you don’t know.
          </AppText>
        </View>
        <NutritionFields values={item} onChange={onChange} onBlur={onBlur} errorFor={errorFor} />
      </View>

      <View style={styles.doneRow}>
        <Button label="Done" variant="secondary" compact icon="check" onPress={onCollapse} />
      </View>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled,
  style,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: object;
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
        style,
      ]}>
      <Icon name={icon} size={18} color="textSecondary" />
    </Pressable>
  );
}

/** Form string → number, 0 when blank or not a number. */
const num = (s: string) => parseNumber(s) ?? 0;

function parseAmount(s: string): number | null {
  const n = parseNumber(s);
  return n != null && n > 0 ? n : null;
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  card: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardOpen: {
    gap: spacing.lg,
    paddingVertical: spacing.lg,
    borderWidth: 1,
    borderColor: colors.text,
  },
  roundedEditor: {
    borderRadius: 32,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 0,
  },
  pill: {
    borderRadius: 32,
    borderWidth: 0,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: 20,
    gap: 0,
  },
  foodName: {
    fontSize: 18,
    lineHeight: 22,
  },
  calories: {
    maxWidth: '45%',
    fontFamily: 'RoundedBlack',
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1,
  },
  cardError: {
    borderWidth: 1,
    borderColor: colors.danger,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 24,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  nutritionLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  removeButton: {
    marginBottom: 6,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  amountControls: {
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
  disabled: {
    opacity: 0.4,
  },
  nutrition: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  doneRow: {
    alignItems: 'flex-end',
  },
}));
