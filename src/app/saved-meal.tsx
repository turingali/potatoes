import { useLocalSearchParams } from 'expo-router';

import { withScreenTheme } from '@/components/screen-theme';
import { describeError } from '@/api/client';
import { useGetSavedMeal } from '@/api/generated/endpoints';
import { MealEditor } from '@/components/meal-editor/meal-editor';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { emptyMealForm, savedMealToForm } from '@/lib/meal-form';

/**
 * Saved-meal sheet.
 *   (no params)  create a saved meal
 *   ?id=         edit a saved meal
 */
function SavedMealScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (id) return <EditSavedMeal id={id} />;
  // Meal type isn't stored on saved meals; the form just needs a value.
  return <MealEditor mode={{ kind: 'saved' }} initial={emptyMealForm('breakfast')} />;
}

function EditSavedMeal({ id }: { id: string }) {
  const query = useGetSavedMeal(id);
  if (query.isPending) return <LoadingSheet title="Edit saved meal" />;
  if (query.isError) {
    return (
      <ErrorSheet title="Edit saved meal" message={describeError(query.error)} retry={query.refetch} />
    );
  }
  return (
    <MealEditor
      key={query.data.id}
      mode={{ kind: 'saved', saved: query.data }}
      initial={savedMealToForm(query.data, 'breakfast')}
    />
  );
}

export default withScreenTheme(SavedMealScreen);
