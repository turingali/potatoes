import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { describeError } from '@/api/client';
import {
  getGetMealQueryKey,
  useCreateMeal,
  useDeleteMeal,
  useUpdateMeal,
} from '@/api/generated/endpoints';
import type { Meal } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import type { ParsedMeal } from '@/lib/meal-form';
import { defaultEatenAt } from '@/lib/meals';
import { dropPhotoUpload, startPhotoUpload } from '@/lib/photo-uploads';
import { removeMealPhoto, type PhotoDraft } from '@/lib/photos';
import { COOKS_KEY, MEALS_LIST_KEY, TAVERN_KEY } from '@/lib/query-client';

type SaveOptions = {
  photo: PhotoDraft;
  /** It isn't the photo the meal opened with. */
  photoChanged: boolean;
  again: boolean;
};

/**
 * Saves and deletes a logged meal. The meal is saved first and throws if that fails. A photo
 * that can’t be removed only shows an alert, because the meal is already safe.
 */
export function useMealActions(meal: Meal | undefined) {
  const queryClient = useQueryClient();
  const createMeal = useCreateMeal();
  const updateMeal = useUpdateMeal();
  const deleteMeal = useDeleteMeal();
  const [photoSaving, setPhotoSaving] = useState(false);
  const wasPinned = !!meal?.sharedAt;

  const refreshTavern = () => {
    queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
    queryClient.invalidateQueries({ queryKey: COOKS_KEY });
  };

  const savePhoto = async (saved: Meal, photo: PhotoDraft, changed: boolean): Promise<Meal> => {
    // Untouched, even if it finished uploading while the meal was open.
    if (meal && !changed) return saved;
    // A new photo uploads after the sheet closes; Today shows it right away from the phone.
    if (photo?.kind === 'picked') {
      startPhotoUpload(saved.id, saved.name, photo.picked);
      return saved;
    }
    // Logging a meal again copies its photo.
    if (photo) {
      startPhotoUpload(saved.id, saved.name, photo.photo);
      return saved;
    }
    if (!meal) return saved;

    setPhotoSaving(true);
    try {
      await dropPhotoUpload(saved.id);
      return await removeMealPhoto(saved.id);
    } catch (e) {
      showAlert('Meal saved', `The photo couldn’t be removed: ${describeError(e)} Open the meal to try again.`);
      return saved;
    } finally {
      setPhotoSaving(false);
    }
  };

  const save = async (day: Date, parsed: ParsedMeal, { photo, photoChanged, again }: SaveOptions) => {
    deleteMeal.reset();
    const eatenAt = meal ? meal.eatenAt : defaultEatenAt(day, parsed.mealType).toISOString();
    const data = { ...parsed, eatenAt, note: meal?.note ?? null };

    let saved = meal
      ? await updateMeal.mutateAsync({ id: meal.id, data })
      : await createMeal.mutateAsync({ data });
    saved = await savePhoto(saved, photo, photoChanged);
    if (!meal) {
      track('meal_logged', {
        meal_type: parsed.mealType,
        items: parsed.items.length,
        has_photo: !!photo,
        again,
      });
    }

    // A photo that finished uploading meanwhile may be missing from this answer.
    queryClient.setQueryData<Meal>(getGetMealQueryKey(saved.id), (cached) =>
      photoChanged || saved.photo ? saved : { ...saved, photo: cached?.photo },
    );
    queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
    if (wasPinned) refreshTavern();
  };

  const remove = async (id: string) => {
    updateMeal.reset();
    await deleteMeal.mutateAsync({ id });
    void dropPhotoUpload(id);
    track('meal_deleted');
    queryClient.removeQueries({ queryKey: getGetMealQueryKey(id) });
    queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
    if (wasPinned) refreshTavern();
  };

  return {
    save,
    remove,
    saving: createMeal.isPending || updateMeal.isPending || photoSaving,
    deleting: deleteMeal.isPending,
    saveError: createMeal.error ?? updateMeal.error,
    deleteError: deleteMeal.error,
  };
}
