import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { colors, radius, spacing } from '@/constants/theme';
import {
  formatAmount,
  formatNumber,
  formatTime,
  hasAnyKcal,
  MEAL_TYPE_LABELS,
  sumNutrition,
  type MealType,
} from '@/lib/meals';

import { AppText } from './app-text';
import { Icon } from './icon';
import { photoSource } from './meal-photo';

type Props = {
  mealType: MealType;
  meals: Meal[];
  onPressMeal: (meal: Meal) => void;
};

/** One meal slot (e.g. Lunch) with its entries and subtotal. Only rendered when it has meals. */
export function MealSection({ mealType, meals, onPressMeal }: Props) {
  const label = MEAL_TYPE_LABELS[mealType];
  const { kcal } = sumNutrition(meals);
  const hasKcal = meals.some(hasAnyKcal);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <AppText variant="heading" accessibilityRole="header">
          {label}
        </AppText>
        {hasKcal ? (
          <AppText variant="label" color="textSecondary" tabular>
            {formatNumber(kcal)} kcal
          </AppText>
        ) : null}
      </View>

      <View style={styles.card}>
        {meals.map((meal, i) => (
          <MealRow key={meal.id} meal={meal} onPress={() => onPressMeal(meal)} divider={i > 0} />
        ))}
      </View>
    </View>
  );
}

function MealRow({ meal, onPress, divider }: { meal: Meal; onPress: () => void; divider: boolean }) {
  const time = formatTime(meal.eatenAt);
  const single = meal.items.length === 1 ? meal.items[0] : null;
  // One item named like the meal: show its amount. Otherwise list what's in it.
  const detail =
    single && single.name === meal.name
      ? formatAmount(single.amount, single.unit)
      : meal.items.map((i) => i.name).join(', ');
  const kcal = hasAnyKcal(meal) ? `${formatNumber(meal.totals.kcal)} kcal` : '—';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${meal.name}, ${detail}, ${time}, ${hasAnyKcal(meal) ? kcal : 'no calories'}`}
      accessibilityHint="Opens the meal to edit"
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      {divider ? <View style={styles.divider} /> : null}
      <View style={styles.thumb}>
        {meal.photo ? (
          <Image source={photoSource(meal.photo)} style={styles.thumbImage} contentFit="cover" transition={150} />
        ) : (
          <Icon name="meal" size={22} color="textTertiary" />
        )}
      </View>
      <View style={styles.rowText}>
        <AppText variant="body" numberOfLines={1}>
          {meal.name}
        </AppText>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {detail} · {time}
        </AppText>
      </View>
      <AppText variant="label" color={hasAnyKcal(meal) ? 'text' : 'textTertiary'} tabular>
        {kcal}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  divider: {
    position: 'absolute',
    top: 0,
    left: spacing.md + 56 + spacing.md,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
