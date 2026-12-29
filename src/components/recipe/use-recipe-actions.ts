import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useCreateSavedMeal, useDeleteRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import { scaledItems, validateMealForm } from '@/lib/meal-form';
import { useRouter } from '@/lib/navigation';
import { RECIPES_KEY, SAVED_MEALS_LIST_KEY } from '@/lib/query-client';

/** Saves one serving of the recipe as a saved meal, which can then be logged from Saved. */
export function useSaveAsMeal(recipe: Recipe) {
  const queryClient = useQueryClient();
  const create = useCreateSavedMeal();
  const [saved, setSaved] = useState(false);

  const run = () => {
    const form = { name: recipe.title, mealType: 'lunch' as const, items: scaledItems(recipe.ingredients, 1 / recipe.servings) };
    const { data } = validateMealForm(form, { requireName: true });
    if (!data) {
      showAlert('This one needs a tweak first', 'Some ingredient amounts don’t add up. Open Edit, check them, then save again.');
      return;
    }
    create.mutate(
      { data: { name: data.name, items: data.items } },
      {
        onSuccess: () => {
          setSaved(true);
          track('saved_meal_created', { items: data.items.length });
          void queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
        },
        onError: (e) => showAlert('Didn’t save just yet', `${describeError(e)} Try again in a moment.`),
      },
    );
  };

  return { run, saved, pending: create.isPending };
}

/** Asks first, deletes, then leaves the screen. */
export function useDeleteAndClose(recipe: Recipe) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const del = useDeleteRecipe();
  const name = recipe.status === 'ready' ? `“${recipe.title}”` : 'this import';

  const confirm = () =>
    showAlert(`Delete ${name}?`, 'Its ingredients, steps and pictures are removed. Meals you logged from it stay.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          del.mutate(
            { id: recipe.id },
            {
              onSuccess: () => {
                track('recipe_deleted');
                queryClient.removeQueries({ queryKey: getGetRecipeQueryKey(recipe.id) });
                void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
                if (router.canGoBack()) router.back();
                else router.replace({ pathname: '/saved', params: { tab: 'recipes' } });
              },
              onError: (e) => showAlert('Couldn’t delete it', describeError(e)),
            },
          ),
      },
    ]);

  return { confirm, pending: del.isPending };
}
