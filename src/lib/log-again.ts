import { useSyncExternalStore } from 'react';

import { describeError } from '@/api/client';
import { createMeal, deleteMeal, getGetMealQueryKey } from '@/api/generated/endpoints';
import type { Item } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';

import { track } from './analytics';
import { showTabBar } from './hide-on-scroll';
import { defaultEatenAt, mealTypeForTime, type MealType } from './meals';
import { dropPhotoUpload, startPhotoUpload } from './photo-uploads';
import type { PhotoDraft } from './photos';
import { MEALS_LIST_KEY, queryClient } from './query-client';

/** Long enough to read it and reach Undo. */
const SHOWN_MS = 6000;

export type MealToLog = { name: string; items: Item[]; photo: PhotoDraft };

/** The meal logged last, while its message is up. `mealId` is missing until the server has it. */
export type JustLogged = { key: string; name: string; eatenAt: Date; mealType: MealType; mealId?: string };

let current: JustLogged | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** A second tap on the same meal this soon is a double tap, not another helping. */
const SAME_TAP_MS = 700;
const lastTap = { key: '', at: 0 };
/** Meals on their way to the server. */
const sending = new Set<string>();
const listeners = new Set<() => void>();

function show(next: JustLogged | null) {
  clearTimeout(timer);
  current = next;
  if (next?.mealId) timer = setTimeout(() => show(null), SHOWN_MS);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const mealKey = (name: string) => name.trim().toLowerCase();

export function useJustLogged() {
  return useSyncExternalStore(subscribe, () => current);
}

export const hideJustLogged = () => show(null);

/** Logs a meal eaten before, with last time's numbers and photo. The message with Undo and Edit shows over the tabs. */
export async function logAgain(meal: MealToLog, day: Date, mealType = mealTypeForTime(new Date())) {
  const key = mealKey(meal.name);
  if (sending.has(key) || (lastTap.key === key && Date.now() - lastTap.at < SAME_TAP_MS)) return;
  Object.assign(lastTap, { key, at: Date.now() });
  sending.add(key);
  const eatenAt = defaultEatenAt(day, mealType);
  const shown: JustLogged = { key, name: meal.name, eatenAt, mealType };
  show(shown);
  showTabBar();
  try {
    const { id } = await createMeal({
      name: meal.name,
      mealType,
      eatenAt: eatenAt.toISOString(),
      items: meal.items.map(({ id: _id, ...item }) => item),
    });
    if (meal.photo) startPhotoUpload(id, meal.name, meal.photo.kind === 'picked' ? meal.photo.picked : meal.photo.photo);
    track('meal_relogged', { meal_type: mealType });
    // Another meal may have been logged meanwhile; its message stays.
    if (current === shown) show({ ...shown, mealId: id });
    void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
  } catch (e) {
    if (current === shown) show(null);
    showAlert(`Couldn’t log ${meal.name}`, describeError(e), [
      { text: 'Not now', style: 'cancel' },
      { text: 'Try again', onPress: () => void logAgain(meal, day, mealType) },
    ]);
  } finally {
    sending.delete(key);
  }
}

export async function undoLogged({ mealId, name }: JustLogged) {
  if (!mealId) return;
  show(null);
  try {
    await deleteMeal(mealId);
    void dropPhotoUpload(mealId);
    track('meal_deleted');
    queryClient.removeQueries({ queryKey: getGetMealQueryKey(mealId) });
    void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
  } catch (e) {
    showAlert(`${name} is still logged`, describeError(e));
  }
}
