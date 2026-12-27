import { useSyncExternalStore } from 'react';

import { describeError } from '@/api/client';
import { getGetMealQueryKey } from '@/api/generated/endpoints';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import { COOKS_KEY, MEALS_LIST_KEY, queryClient, TAVERN_KEY } from '@/lib/query-client';
import { uploadMealPhoto, type PickedPhoto } from '@/lib/photos';

/**
 * Photo uploads that run after the meal sheet has closed, so saving feels instant.
 * While one is in flight, the meal shows the local photo (see usePendingPhoto).
 */
export type PendingPhoto = { mealId: string; photo: PickedPhoto };

let pending: ReadonlyMap<string, PendingPhoto> = new Map();
const listeners = new Set<() => void>();

function update(fn: (next: Map<string, PendingPhoto>) => void) {
  const next = new Map(pending);
  fn(next);
  pending = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Every photo still uploading, by meal ID. */
export function usePendingPhotos(): ReadonlyMap<string, PendingPhoto> {
  return useSyncExternalStore(subscribe, () => pending);
}

/** The photo still uploading for this meal, if any. */
export function usePendingPhoto(mealId: string): PendingPhoto | undefined {
  return useSyncExternalStore(subscribe, () => pending.get(mealId));
}

// Uploads take turns, so adding ten photos doesn't send them all at once.
let lastUpload: Promise<void> = Promise.resolve();

export function startPhotoUpload(mealId: string, mealName: string, photo: PickedPhoto) {
  update((m) => m.set(mealId, { mealId, photo }));
  lastUpload = lastUpload.then(async () => {
    try {
      const meal = await uploadMealPhoto(mealId, photo);
      queryClient.setQueryData(getGetMealQueryKey(mealId), meal);
      // Keep showing the local copy until the lists have the uploaded one, so it never flickers.
      const lists = meal.sharedAt ? [MEALS_LIST_KEY, TAVERN_KEY, COOKS_KEY] : [MEALS_LIST_KEY];
      await Promise.all(lists.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      update((m) => m.delete(mealId));
      track('photo_uploaded', { ok: true });
    } catch (e) {
      update((m) => m.delete(mealId));
      track('photo_uploaded', { ok: false });
      showAlert(`Photo for “${mealName}” didn’t upload`, describeError(e), [
        { text: 'Skip photo', style: 'cancel' },
        { text: 'Try again', onPress: () => startPhotoUpload(mealId, mealName, photo) },
      ]);
    }
  });
}
