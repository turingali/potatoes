import { useSyncExternalStore } from 'react';

import { describeError } from '@/api/client';
import { getGetMealQueryKey } from '@/api/generated/endpoints';
import type { Photo } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import { COOKS_KEY, MEALS_LIST_KEY, queryClient, TAVERN_KEY } from '@/lib/query-client';
import { downloadPhoto, uploadMealPhoto, type PickedPhoto } from '@/lib/photos';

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

/** The photo still uploading for this meal, if any. */
export function usePendingPhoto(mealId: string): PendingPhoto | undefined {
  return useSyncExternalStore(subscribe, () => pending.get(mealId));
}

/** Each meal's newest upload. The next one waits for it, so the photo picked last is the one that stays. */
const running = new Map<string, Promise<void>>();

/** `from` is a photo on this phone, or another meal's to copy. */
export function startPhotoUpload(mealId: string, mealName: string, from: PickedPhoto | Photo) {
  const shown = 'url' in from ? { uri: from.url, width: from.width, height: from.height } : from;
  const entry: PendingPhoto = { mealId, photo: shown };
  /** False once another photo was picked for the meal, or this one was removed. */
  const wanted = () => pending.get(mealId) === entry;
  const settle = () => {
    if (wanted()) update((m) => m.delete(mealId));
  };
  const before = running.get(mealId);
  update((m) => m.set(mealId, entry));

  const upload = (async () => {
    await before;
    if (!wanted()) return;
    try {
      const meal = await uploadMealPhoto(mealId, 'url' in from ? await downloadPhoto(from) : from);
      queryClient.setQueryData(getGetMealQueryKey(mealId), meal);
      // Keep showing the local copy until the lists have the uploaded one, so it never flickers.
      const lists = meal.sharedAt ? [MEALS_LIST_KEY, TAVERN_KEY, COOKS_KEY] : [MEALS_LIST_KEY];
      await Promise.all(lists.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      settle();
      track('photo_uploaded', { ok: true });
    } catch (e) {
      const failed = wanted();
      settle();
      track('photo_uploaded', { ok: false });
      if (!failed) return;
      showAlert(`Photo for “${mealName}” didn’t upload`, describeError(e), [
        { text: 'Skip photo', style: 'cancel' },
        { text: 'Try again', onPress: () => startPhotoUpload(mealId, mealName, from) },
      ]);
    }
  })();
  running.set(mealId, upload);
  void upload.then(() => {
    if (running.get(mealId) === upload) running.delete(mealId);
  });
}

/** The meal's photo was removed: forgets the one still uploading, and resolves once it can't land any more. */
export async function dropPhotoUpload(mealId: string) {
  update((m) => m.delete(mealId));
  await running.get(mealId);
}
