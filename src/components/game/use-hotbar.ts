import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { describeError } from '@/api/client';
import { useCreateMeal, useDeleteMeal } from '@/api/generated/endpoints';
import type { Meal } from '@/api/generated/model';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import type { HotbarEntry } from '@/lib/game';
import { defaultEatenAt, mealTypeForTime, type MealType } from '@/lib/meals';
import { MEALS_LIST_KEY } from '@/lib/query-client';

/** Second tap within this window counts as a double-tap. */
const DOUBLE_TAP_MS = 260;

type Toast =
  | { kind: 'logged'; name: string; mealId: string }
  | { kind: 'removed'; name: string; meal: Meal }
  | { kind: 'none-left'; name: string };

const keyOf = (name: string) => name.trim().toLowerCase();

/**
 * What the hotbar does for the selected day: a tap logs one more of a meal, a quick second tap
 * removes the latest one instead, and either can be undone from the toast.
 */
export function useHotbar(day: Date, dayMeals: Meal[]) {
  const queryClient = useQueryClient();
  const createMeal = useCreateMeal();
  const deleteMeal = useDeleteMeal();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: string; n: number; delta: 1 | -1 } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set while waiting to see if a second tap follows; cleared when the wait ends.
  const lastTap = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(
    () => () => {
      clearTimer(toastTimer);
      if (lastTap.current) clearTimeout(lastTap.current.timer);
    },
    [],
  );

  const refresh = () => queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });

  const showToast = (t: Toast) => {
    setToast(t);
    clearTimer(toastTimer);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  const popFor = (key: string, delta: 1 | -1) => setPop((p) => ({ key, delta, n: (p?.n ?? 0) + 1 }));

  /** How many of this meal are logged on the selected day. */
  const onDay = (key: string) => dayMeals.filter((m) => keyOf(m.name) === key);

  const add = async (entry: HotbarEntry) => {
    setPendingKey(entry.key);
    try {
      const mealType = mealTypeForTime(new Date());
      const created = await createMeal.mutateAsync({ data: relogInput(entry.latest, day, mealType) });
      popFor(entry.key, 1);
      track('meal_relogged', { meal_type: mealType });
      showToast({ kind: 'logged', name: entry.name, mealId: created.id });
      await refresh();
    } catch (e) {
      showAlert(`Couldn’t log ${entry.name}`, describeError(e));
    } finally {
      setPendingKey(null);
    }
  };

  const remove = async (entry: HotbarEntry) => {
    const latest = onDay(entry.key).sort(
      (a, b) => new Date(b.eatenAt).getTime() - new Date(a.eatenAt).getTime(),
    )[0];
    if (!latest) {
      showToast({ kind: 'none-left', name: entry.name });
      return;
    }
    setPendingKey(entry.key);
    try {
      await deleteMeal.mutateAsync({ id: latest.id });
      popFor(entry.key, -1);
      track('meal_deleted');
      showToast({ kind: 'removed', name: entry.name, meal: latest });
      await refresh();
    } catch (e) {
      showAlert(`Couldn’t remove ${entry.name}`, describeError(e));
    } finally {
      setPendingKey(null);
    }
  };

  /** Wait briefly after a tap: a second tap on the same slot means remove instead of add. */
  const onTap = (entry: HotbarEntry) => {
    const prev = lastTap.current;
    if (prev && prev.key === entry.key) {
      clearTimeout(prev.timer);
      lastTap.current = null;
      void remove(entry);
      return;
    }
    if (prev) clearTimeout(prev.timer); // A tap on another slot ends the wait for this one.
    lastTap.current = {
      key: entry.key,
      timer: setTimeout(() => {
        lastTap.current = null;
        void add(entry);
      }, DOUBLE_TAP_MS),
    };
  };

  const undo = async () => {
    if (!toast || toast.kind === 'none-left') return;
    clearTimer(toastTimer);
    try {
      if (toast.kind === 'logged') {
        await deleteMeal.mutateAsync({ id: toast.mealId });
      } else {
        const m = toast.meal;
        await createMeal.mutateAsync({
          data: {
            name: m.name,
            mealType: m.mealType,
            eatenAt: m.eatenAt,
            note: m.note,
            items: m.items.map(({ id: _id, ...item }) => item),
          },
        });
      }
      setToast(null);
      await refresh();
    } catch (e) {
      showAlert('Couldn’t undo', describeError(e));
    }
  };

  return { pendingKey, pop, toast, onDay, add, remove, onTap, undo };
}

function relogInput(meal: Meal, day: Date, mealType: MealType) {
  return {
    name: meal.name,
    mealType,
    eatenAt: defaultEatenAt(day, mealType).toISOString(),
    items: meal.items.map(({ id: _id, ...item }) => item),
  };
}

function clearTimer(timer: { current: ReturnType<typeof setTimeout> | null }) {
  if (timer.current) clearTimeout(timer.current);
  timer.current = null;
}
