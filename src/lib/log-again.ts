import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError, describeError } from '@/api/client';
import { createMeal, deleteMeal, getGetMealQueryKey, listMeals } from '@/api/generated/endpoints';
import type { Item } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';

import { track } from './analytics';
import { defaultEatenAt, mealTypeForTime, toDayParam, type MealType } from './meals';
import { dropPhotoUpload, startPhotoUpload } from './photo-uploads';
import type { PhotoDraft } from './photos';
import { MEALS_LIST_KEY, queryClient } from './query-client';

/** Long enough to read it and reach Undo. */
const SHOWN_MS = 8000;
let shownFor = SHOWN_MS;
/** Longer for people who set their phone to give them more time, such as with TalkBack. */
async function askHowLong() {
  if (Platform.OS === 'android') shownFor = await AccessibilityInfo.getRecommendedTimeoutMillis(SHOWN_MS);
}

export type MealToLog = { name: string; items: Item[]; photo: PhotoDraft };

/** The meal logged last, while its message is up. `mealId` is missing until the server has it. */
export type JustLogged = { key: string; name: string; eatenAt: Date; mealType: MealType; photo: PhotoDraft; mealId?: string };

const photoSource = (photo: NonNullable<PhotoDraft>) => (photo.kind === 'picked' ? photo.picked : photo.photo);

let current: JustLogged | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** A second tap on the same meal this soon is a double tap, not another helping. */
const SAME_TAP_MS = 700;
const lastTap = { key: '', at: 0 };
/** A stalled connection counts as failed after this long. */
const TIME_LIMIT_MS = 30_000;
const TOO_LONG = 'It took too long. Check your internet and try again.';
/** Meals on their way to the server, by name and day: tapping one again adds nothing until it's there. */
const sending = new Set<string>();
const listeners = new Set<() => void>();

function show(next: JustLogged | null) {
  clearTimeout(timer);
  current = next;
  if (next?.mealId) timer = setTimeout(() => show(null), shownFor);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const mealKey = (name: string) => name.trim().toLowerCase();
const sendingKey = (key: string, eatenAt: Date) => `${toDayParam(eatenAt)} ${key}`;

export function useJustLogged() {
  return useSyncExternalStore(subscribe, () => current);
}

export const hideJustLogged = () => show(null);

/** Logs a meal eaten before, with last time's numbers and photo. The message with Undo and Edit shows by the tab bar. */
export function logAgain(meal: MealToLog, day: Date, mealType = mealTypeForTime(new Date())) {
  const key = mealKey(meal.name);
  const now = new Date();
  if (lastTap.key === key && now.getTime() - lastTap.at < SAME_TAP_MS) return;
  Object.assign(lastTap, { key, at: now.getTime() });
  const eatenAt = defaultEatenAt(day, mealType, now);
  // A past day's time is always the same one, so this tells two helpings apart.
  eatenAt.setSeconds(now.getSeconds(), now.getMilliseconds());
  if (sending.has(sendingKey(key, eatenAt))) return;
  void send(meal, { key, name: meal.name, eatenAt, mealType, photo: meal.photo });
}

async function send(meal: MealToLog, shown: JustLogged, retry = false) {
  const mark = sendingKey(shown.key, shown.eatenAt);
  sending.add(mark);
  show(shown);
  void askHowLong();
  const abort = new AbortController();
  const limit = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
  try {
    const eatenAt = shown.eatenAt.toISOString();
    // The answer may have been lost, not the meal.
    const already = retry ? await findLogged(shown, abort.signal) : undefined;
    const { id } =
      already ??
      (await createMeal(
        { name: meal.name, mealType: shown.mealType, eatenAt, items: meal.items.map(({ id: _id, ...item }) => item) },
        { signal: abort.signal },
      ));
    if (meal.photo) startPhotoUpload(id, meal.name, photoSource(meal.photo));
    track('meal_relogged', { meal_type: shown.mealType });
    // Another meal may have been logged meanwhile; its message stays.
    if (current === shown) show({ ...shown, mealId: id });
  } catch (e) {
    if (current === shown) show(null);
    // Signed out: the sign-in page is already up.
    if (e instanceof ApiError && e.status === 401) return;
    const why = abort.signal.aborted ? TOO_LONG : describeError(e);
    showAlert(`Couldn’t log ${meal.name}`, why, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Try again', onPress: () => void send(meal, { ...shown }, true) },
    ]);
  } finally {
    clearTimeout(limit);
    sending.delete(mark);
    void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
  }
}

/** This very meal, if an earlier try got through after all. */
async function findLogged({ key, eatenAt }: JustLogged, signal: AbortSignal) {
  const { meals } = await listMeals(
    { from: eatenAt.toISOString(), to: new Date(eatenAt.getTime() + 1).toISOString() },
    { signal },
  );
  return meals.find((m) => mealKey(m.name) === key);
}

export async function undoLogged({ mealId, name, photo }: JustLogged) {
  if (!mealId) return;
  show(null);
  // First, so a photo arriving after the meal is gone isn't an error.
  void dropPhotoUpload(mealId);
  const abort = new AbortController();
  const limit = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
  try {
    await deleteMeal(mealId, { signal: abort.signal }).catch((e) => {
      // Already deleted from its own page.
      if (!(e instanceof ApiError && e.status === 404)) throw e;
    });
    track('meal_deleted');
    queryClient.removeQueries({ queryKey: getGetMealQueryKey(mealId) });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return;
    if (photo) startPhotoUpload(mealId, name, photoSource(photo));
    showAlert(`Couldn’t undo ${name}`, abort.signal.aborted ? TOO_LONG : describeError(e));
  } finally {
    clearTimeout(limit);
    void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
  }
}
