import { Image } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { FOOD_SPRITES } from '@/lib/food-sprites';
import { mealSprite } from '@/lib/meal-sprite';

/** Pixel picture of a meal, for when it has no photo. */
export function MealIcon({ meal, size }: { meal: Pick<Meal, 'name' | 'items'>; size: number }) {
  const sprite = mealSprite(meal.name, meal.items.map((i) => i.name));
  return (
    <Image
      source={{ uri: FOOD_SPRITES[sprite] }}
      style={{ width: size, height: size }}
      fadeDuration={0}
      accessible={false}
    />
  );
}
