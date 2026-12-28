import { startOfToday } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';

import { withScreenTheme } from '@/components/screen-theme';
import { describeError } from '@/api/client';
import { useGetMeal, useGetRecipe, useGetSavedMeal } from '@/api/generated/endpoints';
import { MealEditor } from '@/components/meal-editor/meal-editor';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { emptyMealForm, mealToForm, recipeServingToForm, savedMealToForm } from '@/lib/meal-form';
import { fromDayParam, MEAL_TYPES, mealTypeForTime, type MealType } from '@/lib/meals';

type Params = { id?: string; savedId?: string; recipeId?: string; date?: string; mealType?: string };

/**
 * Log-meal sheet.
 *   ?date=&mealType=            new meal
 *   ?savedId=&date=&mealType=   new meal pre-filled from a saved meal
 *   ?recipeId=&date=&mealType=  new meal pre-filled with one serving of a recipe
 *   ?id=                        edit an existing meal
 */
function LogMealScreen() {
  const { id, savedId, recipeId, date, mealType } = useLocalSearchParams<Params>();
  const day = fromDayParam(date) ?? startOfToday();
  const type = isMealType(mealType) ? mealType : mealTypeForTime(new Date());

  if (id) return <EditMeal id={id} />;
  if (savedId) return <LogFromSaved savedId={savedId} day={day} mealType={type} />;
  if (recipeId) return <LogFromRecipe recipeId={recipeId} day={day} mealType={type} />;
  return <MealEditor mode={{ kind: 'log', day }} initial={emptyMealForm(type)} />;
}

function EditMeal({ id }: { id: string }) {
  const query = useGetMeal(id);
  if (query.isPending) return <LoadingSheet title="Edit meal" />;
  if (query.isError) {
    return <ErrorSheet title="Edit meal" message={describeError(query.error)} retry={query.refetch} />;
  }
  return (
    <MealEditor
      key={query.data.id}
      mode={{ kind: 'log', day: new Date(query.data.eatenAt), meal: query.data }}
      initial={mealToForm(query.data)}
    />
  );
}

function LogFromSaved({ savedId, day, mealType }: { savedId: string; day: Date; mealType: MealType }) {
  const query = useGetSavedMeal(savedId);
  if (query.isPending) return <LoadingSheet title="Log a meal" />;
  if (query.isError) {
    return <ErrorSheet title="Log a meal" message={describeError(query.error)} retry={query.refetch} />;
  }
  return (
    <MealEditor
      key={query.data.id}
      mode={{ kind: 'log', day }}
      initial={savedMealToForm(query.data, mealType)}
      fromSaved={{ id: query.data.id, name: query.data.name }}
    />
  );
}

function LogFromRecipe({ recipeId, day, mealType }: { recipeId: string; day: Date; mealType: MealType }) {
  const query = useGetRecipe(recipeId);
  if (query.isPending) return <LoadingSheet title="Log a meal" />;
  if (query.isError) {
    return <ErrorSheet title="Log a meal" message={describeError(query.error)} retry={query.refetch} />;
  }
  return <MealEditor key={query.data.id} mode={{ kind: 'log', day }} initial={recipeServingToForm(query.data, mealType)} />;
}

function isMealType(v: string | undefined): v is MealType {
  return !!v && (MEAL_TYPES as string[]).includes(v);
}

export default withScreenTheme(LogMealScreen);
