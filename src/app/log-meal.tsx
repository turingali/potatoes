import { startOfToday } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';

import { describeError } from '@/api/client';
import { useGetMeal, useGetRecipe } from '@/api/generated/endpoints';
import { MealEditor } from '@/components/meal-editor/meal-editor';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { emptyMealForm, mealToForm, recipeServingToForm } from '@/lib/meal-form';
import { fromDayParam, MEAL_TYPES, mealTypeForTime, type MealType } from '@/lib/meals';
import { usePendingPhoto } from '@/lib/photo-uploads';

type Params = { id?: string; recipeId?: string; date?: string; mealType?: string };

/**
 * Log-meal sheet.
 *   ?date=&mealType=            new meal
 *   ?recipeId=&date=&mealType=  new meal pre-filled with one serving of a recipe
 *   ?id=                        edit an existing meal
 */
export default function LogMealScreen() {
  const { id, recipeId, date, mealType } = useLocalSearchParams<Params>();
  const day = fromDayParam(date) ?? startOfToday();
  const type = isMealType(mealType) ? mealType : mealTypeForTime(new Date());

  if (id) return <EditMeal id={id} />;
  if (recipeId) return <LogFromRecipe recipeId={recipeId} day={day} mealType={type} />;
  return <MealEditor day={day} initial={emptyMealForm(type)} />;
}

function EditMeal({ id }: { id: string }) {
  const query = useGetMeal(id);
  const uploading = usePendingPhoto(id)?.photo;
  if (query.isPending) return <LoadingSheet title="Edit meal" />;
  if (!query.data) {
    return <ErrorSheet title="Edit meal" message={describeError(query.error)} retry={query.refetch} />;
  }
  const { photo } = query.data;
  return (
    <MealEditor
      key={query.data.id}
      day={new Date(query.data.eatenAt)}
      meal={query.data}
      initial={mealToForm(query.data)}
      initialPhoto={uploading ? { kind: 'picked', picked: uploading } : photo && { kind: 'saved', photo }}
    />
  );
}

function LogFromRecipe({ recipeId, day, mealType }: { recipeId: string; day: Date; mealType: MealType }) {
  const query = useGetRecipe(recipeId);
  if (query.isPending) return <LoadingSheet title="Log a meal" />;
  if (!query.data) {
    return <ErrorSheet title="Log a meal" message={describeError(query.error)} retry={query.refetch} />;
  }
  return <MealEditor key={query.data.id} day={day} initial={recipeServingToForm(query.data, mealType)} />;
}

function isMealType(v: string | undefined): v is MealType {
  return !!v && (MEAL_TYPES as string[]).includes(v);
}
