import { isSameDay } from 'date-fns';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError, describeError } from '@/api/client';
import { createMeal, deleteMeal, getGetMealQueryKey, listMeals } from '@/api/generated/endpoints';
import type { Item, ListMealsOutputBody, Meal } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';

import { track } from './analytics';
import { defaultEatenAt, mealTypeForTime, toDayParam, type MealType } from './meals';
import { dropPhotoUpload, pendingPhoto, startPhotoUpload } from './photo-uploads';
import { downloadPhoto, type PhotoDraft } from './photos';
import { COOKS_KEY, MEALS_LIST_KEY, queryClient, TAVERN_KEY } from './query-client';

/** Long enough to read it and reach Undo. */
const SHOWN_MS = 8000;
let shownFor = SHOWN_MS;
/** Longer for people who set their phone to give them more time, such as with TalkBack. */
async function askHowLong() {
  if (Platform.OS === 'android') shownFor = await AccessibilityInfo.getRecommendedTimeoutMillis(SHOWN_MS);
}

export type MealToLog = { name: string; items: Item[]; photo: PhotoDraft; note?: string | null };

/** The meal logged or removed last, while its message is up. */
export type JustLogged = {
  key: string;
  name: string;
  eatenAt: Date;
  mealType: MealType;
  photo: PhotoDraft;
  /** Missing until the server is done. */
  mealId?: string;
  /** Set when it was removed, to bring it back with Undo. */
  removed?: Meal;
  /** Undo was tried and failed, though the meal may be back after all. */
  tried?: boolean;
  /** There was none to remove. */
  none?: boolean;
};

export const isBusy = (it: JustLogged) => !it.mealId && !it.none;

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
/** Logged here, but maybe not in the lists yet. */
let fresh: Meal[] = [];
/** Removed here, but maybe still in the lists. */
const removedIds = new Set<string>();
const listeners = new Set<() => void>();

function show(next: JustLogged | null) {
  clearTimeout(timer);
  current = next;
  if (next && !isBusy(next)) timer = setTimeout(() => show(null), shownFor);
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

/** Signed out: nothing of it is for the next person. */
export function forgetJustLogged() {
  fresh = [];
  show(null);
}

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

/** `undoing` is the message to go back to if a removed meal can't be brought back. */
async function send(meal: MealToLog, shown: JustLogged, { retry = false, undoing }: { retry?: boolean; undoing?: JustLogged } = {}) {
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
    const saved =
      already ??
      (await createMeal(
        { name: meal.name, mealType: shown.mealType, eatenAt, note: meal.note, items: meal.items.map(({ id: _id, ...item }) => item) },
        { signal: abort.signal },
      ));
    const { id } = saved;
    fresh = [...fresh, saved];
    if (meal.photo) startPhotoUpload(id, meal.name, photoSource(meal.photo));
    track('meal_relogged', { meal_type: shown.mealType });
    // Another meal may have been logged meanwhile; its message stays.
    if (current === shown) show({ ...shown, mealId: id });
  } catch (e) {
    if (current === shown) show(null);
    // Signed out: the sign-in page is already up.
    if (signedOut(e)) return;
    const why = abort.signal.aborted ? TOO_LONG : describeError(e);
    showAlert(`Couldn’t ${undoing ? 'bring back' : 'log'} ${meal.name}`, why, [
      { text: 'Not now', style: 'cancel', onPress: () => undoing && show({ ...undoing, tried: true }) },
      { text: 'Try again', onPress: () => void send(meal, { ...shown }, { retry: true, undoing }) },
    ]);
  } finally {
    clearTimeout(limit);
    sending.delete(mark);
    void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY }).then(() => {
      const lists = queryClient.getQueriesData<ListMealsOutputBody>({ queryKey: MEALS_LIST_KEY });
      const listed = new Set(lists.flatMap(([, list]) => list?.meals.map((m) => m.id) ?? []));
      fresh = fresh.filter((m) => !listed.has(m.id) && !removedIds.has(m.id));
    });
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

/** Deletes a meal, giving up after a while. Fine if it's already gone. */
async function deleteLogged(mealId: string) {
  const abort = new AbortController();
  const limit = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
  try {
    await deleteMeal(mealId, { signal: abort.signal });
  } catch (e) {
    if (abort.signal.aborted) throw new Error(TOO_LONG);
    if (!(e instanceof ApiError && e.status === 404)) throw e;
  } finally {
    clearTimeout(limit);
    void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
  }
  track('meal_deleted');
  queryClient.removeQueries({ queryKey: getGetMealQueryKey(mealId) });
}

const signedOut = (e: unknown) => e instanceof ApiError && e.status === 401;

/** Takes back what the message says: a meal just logged goes, one just removed returns. */
export async function undoLast(last: JustLogged) {
  const { mealId, name, photo, removed } = last;
  if (!mealId) return;
  if (removed) {
    const { items, note, mealType, eatenAt } = removed;
    const back = { name, items, note, photo };
    return send(back, { key: mealKey(name), name, eatenAt: new Date(eatenAt), mealType, photo }, { retry: last.tried, undoing: last });
  }
  show(null);
  removedIds.add(mealId);
  // First, so a photo arriving after the meal is gone isn't an error.
  void dropPhotoUpload(mealId);
  try {
    await deleteLogged(mealId);
  } catch (e) {
    removedIds.delete(mealId);
    if (signedOut(e)) return;
    if (photo) startPhotoUpload(mealId, name, photoSource(photo));
    showAlert(`Couldn’t undo ${name}`, describeError(e));
  }
}

/** Removes the `name` logged last for that day. `dayMeals` is what the day's list has so far. */
export function removeLast(name: string, day: Date, dayMeals: Meal[]) {
  const key = mealKey(name);
  if (sending.has(sendingKey(key, day))) return;
  const [meal] = [...fresh.filter((m) => isSameDay(new Date(m.eatenAt), day)), ...dayMeals]
    .filter((m) => mealKey(m.name) === key && !removedIds.has(m.id))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (!meal) return show({ key, name, eatenAt: day, mealType: 'snack', photo: null, none: true });
  if (!meal.sharedAt) return void remove(meal);
  showAlert(`Remove ${meal.name}?`, 'It’s on the Tavern board too. Undo can bring the meal back, but not the post or its likes.', [
    { text: 'Keep', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => void remove(meal) },
  ]);
}

async function remove(meal: Meal) {
  const { id, name, mealType } = meal;
  const eatenAt = new Date(meal.eatenAt);
  const shown: JustLogged = { key: mealKey(name), name, eatenAt, mealType, photo: null, removed: meal };
  const mark = sendingKey(shown.key, eatenAt);
  sending.add(mark);
  show(shown);
  void askHowLong();
  try {
    const photo = await keepPhoto(meal);
    await deleteLogged(id);
    removedIds.add(id);
    void dropPhotoUpload(id);
    // Even over another meal's message: this is the only way back.
    show({ ...shown, mealId: id, photo });
    if (meal.sharedAt) {
      void queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
      void queryClient.invalidateQueries({ queryKey: COOKS_KEY });
    }
  } catch (e) {
    if (current === shown) show(null);
    if (!signedOut(e)) showAlert(`Couldn’t remove ${name}`, describeError(e));
  } finally {
    sending.delete(mark);
  }
}

/** The meal's photo on this phone, for Undo: the server deletes its own with the meal. Fails if it can't be had. */
async function keepPhoto({ id, photo }: Meal): Promise<PhotoDraft> {
  const uploading = pendingPhoto(id);
  if (uploading && !uploading.uri.startsWith('http')) return { kind: 'picked', picked: uploading };
  const from = uploading ? { url: uploading.uri, width: uploading.width, height: uploading.height } : photo;
  if (!from) return null;
  const abort = new AbortController();
  const limit = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
  try {
    return { kind: 'picked', picked: await downloadPhoto(from, id, abort.signal) };
  } finally {
    clearTimeout(limit);
  }
}
