import { isSameDay } from 'date-fns';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError, describeError } from '@/api/client';
import { createMeal, deleteMeal, getGetMealQueryKey, listMeals } from '@/api/generated/endpoints';
import type { Item, Meal } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';

import { track } from './analytics';
import { defaultEatenAt, mealTypeForTime, toDayParam, type MealType } from './meals';
import { dropPhotoUpload, startPhotoUpload } from './photo-uploads';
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
        { name: meal.name, mealType: shown.mealType, eatenAt, note: meal.note, items: meal.items.map(({ id: _id, ...item }) => item) },
        { signal: abort.signal },
      ));
    if (meal.photo) startPhotoUpload(id, meal.name, photoSource(meal.photo));
    track('meal_relogged', { meal_type: shown.mealType });
    // Another meal may have been logged meanwhile; its message stays.
    if (current === shown) show({ ...shown, mealId: id });
  } catch (e) {
    if (current === shown) show(null);
    // Signed out: the sign-in page is already up.
    if (signedOut(e)) return;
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
export async function undoLast({ mealId, name, photo, removed }: JustLogged) {
  if (removed) {
    const { items, note, mealType, eatenAt } = removed;
    const back = { name, items, note, photo };
    return send(back, { key: mealKey(name), name, eatenAt: new Date(eatenAt), mealType, photo });
  }
  if (!mealId) return;
  show(null);
  // First, so a photo arriving after the meal is gone isn't an error.
  void dropPhotoUpload(mealId);
  try {
    await deleteLogged(mealId);
  } catch (e) {
    if (signedOut(e)) return;
    if (photo) startPhotoUpload(mealId, name, photoSource(photo));
    showAlert(`Couldn’t undo ${name}`, describeError(e));
  }
}

/** Removes the last `name` eaten that day. `dayMeals` is what the day's list has so far. */
export function removeLast(name: string, day: Date, dayMeals: Meal[]) {
  const key = mealKey(name);
  // Logged a moment ago, and the list doesn't have it yet.
  const last = current;
  if (last?.key === key && last.mealId && !last.removed && isSameDay(last.eatenAt, day) && !dayMeals.some((m) => m.id === last.mealId)) {
    return void undoLast(last);
  }
  const meal = dayMeals
    .filter((m) => mealKey(m.name) === key)
    .sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt))[0];
  if (!meal) return show({ key, name, eatenAt: day, mealType: 'snack', photo: null, none: true });
  if (!meal.sharedAt) return void remove(meal);
  showAlert(`Remove ${meal.name}?`, 'It’s on the Tavern board too, and its likes go with it.', [
    { text: 'Keep', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => void remove(meal) },
  ]);
}

async function remove(meal: Meal) {
  const { id, name, mealType } = meal;
  const shown: JustLogged = { key: mealKey(name), name, eatenAt: new Date(meal.eatenAt), mealType, photo: null, removed: meal };
  show(shown);
  void askHowLong();
  try {
    // The server deletes the photo with the meal, so Undo needs a copy.
    const picked = meal.photo ? await downloadPhoto(meal.photo, id).catch(() => null) : null;
    await deleteLogged(id);
    void dropPhotoUpload(id);
    if (current === shown) show({ ...shown, mealId: id, photo: picked && { kind: 'picked', picked } });
    if (meal.sharedAt) {
      void queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
      void queryClient.invalidateQueries({ queryKey: COOKS_KEY });
    }
  } catch (e) {
    if (current === shown) show(null);
    if (!signedOut(e)) showAlert(`Couldn’t remove ${name}`, describeError(e));
  }
}
