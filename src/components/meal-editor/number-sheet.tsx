import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Dropdown } from '@/components/dropdown';
import { FoodIcon } from '@/components/food-icon';
import { RoundButton } from '@/components/round-button';
import { faded, radius, size, spacing } from '@/constants/theme';
import { itemErrorKey, settleAmount, updateItem, validateMealForm, type ItemField, type ItemFormValues } from '@/lib/meal-form';
import { formatNumber, UNIT_LABELS, UNITS, type Unit } from '@/lib/meals';
import { pressKey } from '@/lib/number-pad';
import { checkEnergy, parseNutrients } from '@/lib/nutrition';
import { themedStyles } from '@/lib/theme';

import { NumberDial } from './number-dial';
import { NumberPad } from './number-pad';

type NumberField = Exclude<ItemField, 'name' | 'unit'>;

const NUMBERS: { field: NumberField; label: string }[] = [
  { field: 'amount', label: 'Amount' },
  { field: 'kcal', label: 'Calories' },
  { field: 'proteinG', label: 'Protein' },
  { field: 'carbsG', label: 'Carbs' },
  { field: 'fatG', label: 'Fat' },
  { field: 'fiberG', label: 'Fiber' },
];
const CALORIES = 1;

type Props = {
  item: ItemFormValues;
  onChange: (item: ItemFormValues) => void;
  /** Back to where it was opened from. */
  onBack: () => void;
  onRename: () => void;
  onDone: () => void;
  /** Only for a food that's already in the meal. */
  onRemove?: () => void;
};

/** The second question: how many calories, and any other number, one at a time. */
export function NumberSheet({ item, onChange, onBack, onRename, onDone, onRemove }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(CALORIES);
  const [tried, setTried] = useState(false);

  const { field } = NUMBERS[index];
  const { errors } = validateMealForm({ name: '', mealType: 'snack', items: [item] });
  // An amount passes through 0 on the way to 0.5, so it's only checked on Done.
  const error = field !== 'amount' || tried ? errors[itemErrorKey(0, field)] : undefined;

  const show = (next: number) => {
    // Numbers typed before the amount are for that amount from now on.
    if (field === 'amount') onChange(settleAmount(item));
    setIndex(next);
  };

  const done = () => {
    const wrong = NUMBERS.findIndex((n) => errors[itemErrorKey(0, n.field)]);
    if (wrong < 0) return onDone();
    setTried(true);
    setIndex(wrong);
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, styles.scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onBack} accessible={false} />
      </Animated.View>

      <Animated.View
        entering={SlideInDown.duration(260)}
        exiting={SlideOutDown.duration(200)}
        style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.header}>
          <RoundButton icon="chevronLeft" label="Back" onPress={onBack} />
          <Pressable
            onPress={onRename}
            accessibilityRole="button"
            accessibilityLabel={item.name}
            accessibilityHint="Changes the name"
            style={({ pressed }) => [styles.name, pressed && styles.pressed]}>
            <FoodIcon name={item.name} />
            <AppText variant="row" color="accentPressed" numberOfLines={1} style={styles.nameText}>
              {item.name}
            </AppText>
          </Pressable>
          {onRemove ? (
            <RoundButton icon="trash" label={`Remove ${item.name}`} onPress={onRemove} />
          ) : (
            <View style={styles.balance} />
          )}
        </View>

        <NumberDial
          numbers={NUMBERS.map((n) => ({ label: n.label, value: item[n.field], unit: unitOf(n.field, item.unit) }))}
          index={index}
          onIndexChange={show}
        />

        <View style={styles.under}>
          {error ? (
            <AppText variant="caption" color="danger" style={styles.centered} accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : field === 'amount' ? (
            <Dropdown<Unit>
              value={item.unit}
              options={UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
              onChange={(unit) => onChange(updateItem(item, 'unit', unit))}
              accessibilityLabel="Unit"
            />
          ) : (
            <Hint item={item} field={field} />
          )}
        </View>

        <View style={styles.bottom}>
          <NumberPad
            decimals={field !== 'kcal'}
            onKey={(key) => {
              const next = pressKey(item[field], key, field !== 'kcal');
              if (next !== item[field]) onChange(updateItem(item, field, next));
            }}
            onClear={() => onChange(updateItem(item, field, ''))}
          />
          <Button label="Done" onPress={done} />
        </View>
      </Animated.View>
    </View>
  );
}

/** Under the calories: a warning when they're far from what the protein, carbs and fat add up to. */
function Hint({ item, field }: { item: ItemFormValues; field: NumberField }) {
  const styles = useStyles();
  const check = checkEnergy(parseNutrients(item));
  if (field !== 'kcal' || check.kind === 'ok') return null;
  return (
    <AppText variant="caption" color="danger" style={styles.centered}>
      Protein, carbs and fat add up to about {formatNumber(check.estimate)} kcal
    </AppText>
  );
}

const unitOf = (field: NumberField, unit: Unit) => (field === 'amount' ? unit : field === 'kcal' ? 'kcal' : 'g');

const useStyles = themedStyles((colors) => ({
  scrim: {
    backgroundColor: colors.scrim,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: spacing.lg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  name: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: size.compact,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  nameText: {
    flexShrink: 1,
  },
  pressed: {
    opacity: faded.pressed,
  },
  balance: {
    width: size.compact,
  },
  under: {
    minHeight: size.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  centered: {
    textAlign: 'center',
  },
  bottom: {
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
}));
