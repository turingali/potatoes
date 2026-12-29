import { useSyncExternalStore } from 'react';

import { describeError } from '@/api/client';
import { getGetMealQueryKey } from '@/api/generated/endpoints';
import type { Meal, Photo } from '@/api/generated/model';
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

export const pendingPhoto = (mealId: string) => pending.get(mealId)?.photo;

/** The photo still uploading for this meal, if any. */
export function usePendingPhoto(mealId: string): PendingPhoto | undefined {
  return useSyncExternalStore(subscribe, () => pending.get(mealId));
}

/** A stalled connection counts as failed after this long, so it can be tried again. */
const TIME_LIMIT_MS = 2 * 60 * 1000;

/** Stopping an upload can't take back a photo the server already has, so a removal lets it finish for this long first. */
const GRACE_MS = 4000;

/** What each meal's photo was last asked to be: this upload, or null for removed. */
const latest = new Map<string, PendingPhoto | null>();
/** The upload being sent for each meal. The next one stops it and waits, so the last choice is the one that stays. */
const sending = new Map<string, { stop: () => void; done: Promise<unknown> }>();

/** `from` is a photo on this phone, or another meal's to copy. */
export function startPhotoUpload(mealId: string, mealName: string, from: PickedPhoto | Photo) {
  const shown = 'url' in from ? { uri: from.url, width: from.width, height: from.height } : from;
  const entry: PendingPhoto = { mealId, photo: shown };
  const wanted = () => latest.get(mealId) === entry;
  const hide = () => {
    if (pending.get(mealId) === entry) update((m) => m.delete(mealId));
  };

  const before = sending.get(mealId);
  before?.stop();
  latest.set(mealId, entry);
  update((m) => m.set(mealId, entry));

  const abort = new AbortController();
  const upload = (async () => {
    await before?.done.catch(() => {});
    if (!wanted()) return undefined;
    const limit = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
    try {
      const picked = 'url' in from ? await downloadPhoto(from, mealId, abort.signal) : from;
      if (!wanted()) return undefined;
      return await uploadMealPhoto(mealId, picked, abort.signal);
    } finally {
      clearTimeout(limit);
    }
  })();
  const sent = { stop: () => abort.abort(), done: upload };
  sending.set(mealId, sent);

  void (async () => {
    try {
      const meal = await upload;
      if (sending.get(mealId) === sent) sending.delete(mealId);
      if (!meal || !wanted()) return;
      // Only the photo: the rest of this answer may be older than a save made meanwhile.
      queryClient.setQueryData<Meal>(getGetMealQueryKey(mealId), (cached) =>
        cached ? { ...cached, photo: meal.photo } : meal,
      );
      track('photo_uploaded', { ok: true });
      // Keep showing the local copy until the lists have the uploaded one, so it never flickers.
      const lists = meal.sharedAt ? [MEALS_LIST_KEY, TAVERN_KEY, COOKS_KEY] : [MEALS_LIST_KEY];
      await Promise.all(lists.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      hide();
    } catch (e) {
      if (sending.get(mealId) === sent) sending.delete(mealId);
      hide();
      if (!wanted()) return;
      track('photo_uploaded', { ok: false });
      showAlert(`Photo for “${mealName}” didn’t upload`, describeError(e), [
        { text: 'Skip photo', style: 'cancel' },
        {
          text: 'Try again',
          onPress: () => {
            // Another photo may have been picked, or this one removed, before the answer.
            if (wanted()) startPhotoUpload(mealId, mealName, from);
          },
        },
      ]);
    }
  })();
}

/** The meal or its photo was removed: ends an upload still going, and resolves once it has. */
export async function dropPhotoUpload(mealId: string) {
  latest.set(mealId, null);
  update((m) => m.delete(mealId));
  const current = sending.get(mealId);
  if (!current) return;
  const grace = setTimeout(current.stop, GRACE_MS);
  await current.done.catch(() => {});
  clearTimeout(grace);
}
