import { startOfToday } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { describeError } from '@/api/client';
import { useGetMeal, useGetRecipe } from '@/api/generated/endpoints';
import { MealEditor } from '@/components/meal-editor/meal-editor';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { emptyMealForm, mealToForm, recipeServingToForm, usualMealToForm } from '@/lib/meal-form';
import { fromDayParam, MEAL_TYPES, mealTypeForTime, type MealType } from '@/lib/meals';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { usualMealPhoto } from '@/lib/photos';
import { useUsualMeals } from '@/lib/use-usual-meals';
import type { UsualMeal } from '@/lib/usual-meals';

type Params = { id?: string; again?: string; recipeId?: string; date?: string; mealType?: string };

/**
 * Log-meal sheet.
 *   ?date=&mealType=            new meal
 *   ?again=&date=&mealType=     new meal pre-filled from one eaten before (its key)
 *   ?recipeId=&date=&mealType=  new meal pre-filled with one serving of a recipe
 *   ?id=                        edit an existing meal
 */
export default function LogMealScreen() {
  const { id, again, recipeId, date, mealType } = useLocalSearchParams<Params>();
  const day = fromDayParam(date) ?? startOfToday();
  const type = isMealType(mealType) ? mealType : mealTypeForTime(new Date());

  if (id) return <EditMeal id={id} />;
  if (again) return <LogAgain again={again} day={day} mealType={type} />;
  if (recipeId) return <LogFromRecipe recipeId={recipeId} day={day} mealType={type} />;
  return <MealEditor day={day} initial={emptyMealForm(type)} />;
}

function EditMeal({ id }: { id: string }) {
  const query = useGetMeal(id);
  const uploading = usePendingPhoto(id)?.photo;
  if (query.isPending) return <LoadingSheet title="Edit meal" />;
  if (query.isError) {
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

function LogAgain({ again, day, mealType }: { again: string; day: Date; mealType: MealType }) {
  const { meals, pending, failed, refresh } = useUsualMeals();
  // Kept from when it opened, so a refresh doesn't change it while it's being edited.
  const [opened, setOpened] = useState<UsualMeal>();
  const meal = opened ?? (pending ? undefined : meals.find((m) => m.key === again));
  if (meal && !opened) setOpened(meal);

  if (meal) {
    return (
      <MealEditor
        key={meal.key}
        day={day}
        initial={usualMealToForm(meal, mealType)}
        initialPhoto={usualMealPhoto(meal)}
        again
      />
    );
  }
  if (pending) return <LoadingSheet title="Log a meal" />;
  return (
    <ErrorSheet
      title="Log a meal"
      message={failed ? 'Your meals didn’t load.' : 'This meal isn’t in your list any more.'}
      retry={refresh}
    />
  );
}

function LogFromRecipe({ recipeId, day, mealType }: { recipeId: string; day: Date; mealType: MealType }) {
  const query = useGetRecipe(recipeId);
  if (query.isPending) return <LoadingSheet title="Log a meal" />;
  if (query.isError) {
    return <ErrorSheet title="Log a meal" message={describeError(query.error)} retry={query.refetch} />;
  }
  return <MealEditor key={query.data.id} day={day} initial={recipeServingToForm(query.data, mealType)} />;
}

function isMealType(v: string | undefined): v is MealType {
  return !!v && (MEAL_TYPES as string[]).includes(v);
}
