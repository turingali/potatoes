import { addDays, startOfToday, subDays } from 'date-fns';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useListMeals } from '@/api/generated/endpoints';
import type { Item, SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { FOOD_ICON_WIDTH, FoodIcon } from '@/components/food-icon';
import { ListGroup, ListRow } from '@/components/list-group';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { formatAmount, formatNumber } from '@/lib/meals';
import { matchFoods, pastFoods } from '@/lib/past-foods';

import { SavedMealPicker } from './saved-meal-picker';

/** How far back to look. The server allows up to 62 days at once. */
const DAYS_BACK = 60;
const MAX_SHOWN = 6;

type Props = {
  name: string;
  onChangeName: (name: string) => void;
  onNext: () => void;
  autoFocus: boolean;
  /** Adds a food from before as it was. Without it, only the name is asked for. */
  onPickFood?: (food: Item) => void;
  /** Fills in a whole saved meal. */
  onPickSaved?: (saved: SavedMeal) => void;
};

/** The first question: what the food is, or one from before in a single tap. */
export function FoodFinder({ name, onChangeName, onNext, autoFocus, onPickFood, onPickSaved }: Props) {
  const [range] = useState(() => ({
    from: subDays(startOfToday(), DAYS_BACK).toISOString(),
    to: addDays(startOfToday(), 1).toISOString(),
  }));
  const { data } = useListMeals(range, { query: { enabled: !!onPickFood } });
  const foods = onPickFood ? matchFoods(pastFoods(data?.meals ?? []), name).slice(0, MAX_SHOWN) : [];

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

      {foods.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            You had before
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

      {onPickSaved && !name.trim() ? <SavedMealPicker onPick={onPickSaved} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
});
