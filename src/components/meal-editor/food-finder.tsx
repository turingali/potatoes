import { ScrollView, StyleSheet } from 'react-native';

import type { Item } from '@/api/generated/model';
import { Chip } from '@/components/chip';
import { spacing } from '@/constants/theme';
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
  onPickFood: (food: Item) => void;
  onPickMeal?: (meal: UsualMeal) => void;
};

export function FoodFinder({ name, onPickFood, onPickMeal }: Props) {
  const usual = useUsualMeals();
  const typing = name.trim() !== '';

  // Nothing until all of it is here, so rows don't move under a finger.
  const meals = onPickMeal && !usual.pending ? matchNames(usual.meals, name).slice(0, typing ? MAX_MEALS_TYPED : MAX_SHOWN) : [];
  // Starting a meal suggests whole meals; its foods come up when typing, or when adding to it.
  const foods =
    !usual.pending && (typing || !onPickMeal)
      ? matchNames(pastFoods(usual.logged), name)
          .filter((food) => !meals.some((meal) => meal.name.toLowerCase() === food.name.toLowerCase()))
          .filter((f) => typing || f.kcal == null || f.kcal >= MIN_KCAL)
          .slice(0, MAX_SHOWN - meals.length)
      : [];

  if (!foods.length && !meals.length) return null;

  return (
    <ScrollView horizontal style={styles.strip} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {meals.map((meal) => (
        <Chip key={meal.key} selected={false} label={meal.name} onPress={() => onPickMeal?.(meal)} />
      ))}
      {foods.map((food) => (
        <Chip key={food.id} selected={false} label={food.name} onPress={() => onPickFood(food)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0 },
  row: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
});
