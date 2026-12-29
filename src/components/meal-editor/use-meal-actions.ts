import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { describeError } from '@/api/client';
import {
  getGetMealQueryKey,
  getGetSavedMealQueryKey,
  getListSavedMealsQueryKey,
  shareMeal,
  useCreateMeal,
  useCreateSavedMeal,
  useDeleteMeal,
  useDeleteSavedMeal,
  useUpdateMeal,
  useUpdateSavedMeal,
} from '@/api/generated/endpoints';
import type { ListSavedMealsOutputBody, Meal, SavedMeal } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import type { ParsedMeal } from '@/lib/meal-form';
import { defaultEatenAt } from '@/lib/meals';
import { startPhotoUpload } from '@/lib/photo-uploads';
import { removeMealPhoto, type PhotoDraft } from '@/lib/photos';
import { COOKS_KEY, MEALS_LIST_KEY, SAVED_MEALS_LIST_KEY, TAVERN_KEY } from '@/lib/query-client';
import { keepSavedMealPhoto } from '@/lib/saved-meal-photos';

/** The saved meal a log entry was filled in from. */
export type SavedMealRef = { id: string; name: string };

/** What the person chose in the editor besides the meal itself. */
type LogChoices = {
  photo: PhotoDraft;
  pinned: boolean;
  pickedSaved?: SavedMealRef;
  alsoUpdateSaved: boolean;
  addToSaved: boolean;
};

/**
 * Saves and deletes a logged meal. The meal is saved first and throws if that fails. The steps
 * after it (photo, Tavern pin, saved meal) only show an alert, because the meal is already safe.
 */
export function useLoggedMealActions(meal: Meal | undefined) {
  const queryClient = useQueryClient();
  const createMeal = useCreateMeal();
  const updateMeal = useUpdateMeal();
  const deleteMeal = useDeleteMeal();
  const savedMeals = useSavedMealActions();
  const [photoSaving, setPhotoSaving] = useState(false);
  const wasPinned = !!meal?.sharedAt;

  const refreshTavern = () => {
    queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
    queryClient.invalidateQueries({ queryKey: COOKS_KEY });
  };

  const savePhoto = async (saved: Meal, photo: PhotoDraft): Promise<Meal> => {
    // A new photo uploads after the sheet closes; Today shows it right away from the phone.
    if (photo?.kind === 'picked') {
      startPhotoUpload(saved.id, saved.name, photo.picked);
      return saved;
    }
    const removed = !photo && !!meal?.photo;
    if (!removed) return saved;

    setPhotoSaving(true);
    try {
      return await removeMealPhoto(saved.id);
    } catch (e) {
      showAlert('Meal saved', `The photo couldn’t be removed: ${describeError(e)} Open the meal to try again.`);
      return saved;
    } finally {
      setPhotoSaving(false);
    }
  };

  const savePin = async (saved: Meal, pinned: boolean): Promise<Meal> => {
    if (pinned === wasPinned) return saved;
    try {
      const updated = await shareMeal(saved.id, { shared: pinned });
      track('meal_pinned', { pinned });
      return updated;
    } catch (e) {
      showAlert('Meal saved', `It couldn’t be ${pinned ? 'pinned to' : 'taken off'} the Tavern: ${describeError(e)}`);
      return saved;
    }
  };

  const saveToSavedMeals = async (parsed: ParsedMeal, choices: LogChoices) => {
    const { pickedSaved, alsoUpdateSaved, addToSaved } = choices;
    if (pickedSaved && alsoUpdateSaved) {
      try {
        await savedMeals.update(pickedSaved.id, parsed);
      } catch (e) {
        showAlert(
          'Meal logged',
          `“${pickedSaved.name}” couldn’t be updated: ${describeError(e)} You can edit it from the Saved tab.`,
        );
      }
    } else if (addToSaved) {
      try {
        const created = await savedMeals.create(parsed);
        if (choices.photo?.kind === 'picked') keepSavedMealPhoto(created.id, choices.photo.picked);
      } catch (e) {
        showAlert(
          'Meal logged',
          `It couldn’t be added to your saved meals: ${describeError(e)} You can add it from the Saved tab.`,
        );
      }
    }
  };

  const save = async (day: Date, parsed: ParsedMeal, choices: LogChoices) => {
    const { photo, pinned, pickedSaved } = choices;
    const eatenAt = meal ? meal.eatenAt : defaultEatenAt(day, parsed.mealType).toISOString();
    const data = { ...parsed, eatenAt, note: meal?.note ?? null };

    let saved = meal
      ? await updateMeal.mutateAsync({ id: meal.id, data })
      : await createMeal.mutateAsync({ data });
    saved = await savePhoto(saved, photo);
    if (!meal) {
      track('meal_logged', {
        meal_type: parsed.mealType,
        items: parsed.items.length,
        has_photo: photo?.kind === 'picked',
        pinned,
        from_saved: !!pickedSaved,
      });
    }
    saved = await savePin(saved, pinned);

    queryClient.setQueryData(getGetMealQueryKey(saved.id), saved);
    queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
    if (pinned || wasPinned) refreshTavern();

    await saveToSavedMeals(parsed, choices);
  };

  const remove = async (id: string) => {
    await deleteMeal.mutateAsync({ id });
    track('meal_deleted');
    queryClient.removeQueries({ queryKey: getGetMealQueryKey(id) });
    queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
    if (wasPinned) refreshTavern();
  };

  return {
    save,
    remove,
    saving: createMeal.isPending || updateMeal.isPending || photoSaving || savedMeals.saving,
    deleting: deleteMeal.isPending,
    // Failing to add a new saved meal already showed an alert, so it isn't repeated here.
    saveError: createMeal.error ?? updateMeal.error ?? savedMeals.updateError,
    deleteError: deleteMeal.error,
  };
}

/** Creates, updates and deletes saved meals, keeping the Saved tab in step. Each throws if it fails. */
export function useSavedMealActions() {
  const queryClient = useQueryClient();
  const createSaved = useCreateSavedMeal();
  const updateSaved = useUpdateSavedMeal();
  const deleteSaved = useDeleteSavedMeal();

  const refreshList = () => queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });

  /** Put an updated saved meal into the cache right away, so the Saved tab never shows the old name. */
  const showNow = (updated: SavedMeal) => {
    queryClient.setQueryData(getGetSavedMealQueryKey(updated.id), updated);
    queryClient.setQueryData<ListSavedMealsOutputBody>(getListSavedMealsQueryKey(), (old) =>
      old ? { ...old, savedMeals: old.savedMeals.map((m) => (m.id === updated.id ? updated : m)) } : old,
    );
  };

  const create = async ({ name, items }: ParsedMeal) => {
    const created = await createSaved.mutateAsync({ data: { name, items } });
    void refreshList();
    return created;
  };

  const update = async (id: string, { name, items }: ParsedMeal) => {
    showNow(await updateSaved.mutateAsync({ id, data: { name, items } }));
    void refreshList();
  };

  const remove = async (id: string) => {
    await deleteSaved.mutateAsync({ id });
    keepSavedMealPhoto(id, null);
    queryClient.removeQueries({ queryKey: getGetSavedMealQueryKey(id) });
    void refreshList();
  };

  return {
    create,
    update,
    remove,
    saving: createSaved.isPending || updateSaved.isPending,
    deleting: deleteSaved.isPending,
    createError: createSaved.error,
    updateError: updateSaved.error,
    deleteError: deleteSaved.error,
  };
}
