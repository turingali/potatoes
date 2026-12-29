import { StyleSheet, View } from 'react-native';

import type { Item } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { FOOD_ICON_WIDTH, FoodIcon } from '@/components/food-icon';
import { ListGroup, ListRow } from '@/components/list-group';
import { TextField } from '@/components/text-field';
import { THUMB, UsualMealRow } from '@/components/usual-meal-list';
import { spacing } from '@/constants/theme';
import { formatAmount, formatNumber } from '@/lib/meals';
import { pastFoods } from '@/lib/past-foods';
import { useUsualMeals } from '@/lib/use-usual-meals';
import { matchNames, type UsualMeal } from '@/lib/usual-meals';

const MAX_SHOWN = 8;
/** While typing, meals leave room for foods. */
const MAX_MEALS_TYPED = 4;
/** Salt and spices aren't suggested, only found by typing. */
const MIN_KCAL = 5;

type Props = {
  name: string;
  onChangeName: (name: string) => void;
  onNext: () => void;
  autoFocus: boolean;
  /** Adds a food from before as it was. Without it, only the name is asked for. */
  onPickFood?: (food: Item) => void;
  /** Logs a whole meal from before again. */
  onPickMeal?: (meal: UsualMeal) => void;
};

/** The first question: what it is, or a meal or food from before in a single tap. */
export function FoodFinder({ name, onChangeName, onNext, autoFocus, onPickFood, onPickMeal }: Props) {
  const usual = useUsualMeals();
  const typing = name.trim() !== '';

  // Nothing until all of it is here, so rows don't move under a finger.
  const meals = onPickMeal && !usual.pending ? matchNames(usual.meals, name).slice(0, typing ? MAX_MEALS_TYPED : MAX_SHOWN) : [];
  const shown = new Set(meals.map((m) => m.key));
  // Starting a meal suggests whole meals; its foods come up when typing, or when adding to it.
  const foods =
    onPickFood && !usual.pending && (typing || !onPickMeal)
      ? matchNames(pastFoods(usual.logged), name)
          .filter((f) => !shown.has(f.name.trim().toLowerCase()) && (typing || f.kcal == null || f.kcal >= MIN_KCAL))
          .slice(0, MAX_SHOWN - meals.length)
      : [];

  return (
    <>
      <TextField
        label="Food"
        value={name}
        onChangeText={onChangeName}
        placeholder="e.g. Paneer bhurji"
        autoFocus={autoFocus}
        autoCapitalize="sentences"
        maxLength={200}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={onNext}
      />

      {meals.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            Tap to log again
          </AppText>
          <ListGroup inset={spacing.lg + THUMB + spacing.md}>
            {meals.map((meal) => (
              <UsualMealRow key={meal.key} meal={meal} onPress={() => onPickMeal?.(meal)} />
            ))}
          </ListGroup>
        </View>
      ) : null}

      {foods.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            {onPickMeal ? 'Start with a food' : 'You had before'}
          </AppText>
          <ListGroup inset={spacing.lg + FOOD_ICON_WIDTH + spacing.md}>
            {foods.map((food) => {
              const amount = formatAmount(food.amount, food.unit);
              const kcal = food.kcal == null ? undefined : `${formatNumber(food.kcal)} kcal`;
              return (
                <ListRow
                  key={food.id}
                  title={food.name}
                  subtitle={amount}
                  value={kcal}
                  leading={<FoodIcon name={food.name} />}
                  onPress={() => onPickFood?.(food)}
                  accessibilityLabel={[food.name, amount, kcal].filter(Boolean).join(', ')}
                  accessibilityHint="Adds it with these numbers"
                />
              );
            })}
          </ListGroup>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
});
