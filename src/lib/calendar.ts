import { addDays, getDaysInMonth, startOfMonth } from 'date-fns';

import type { Meal, Photo } from '@/api/generated/model';

/** The photo each day of the month shows, by day number: the one from its biggest meal, or the newest if they tie. */
export function photoByDay(meals: Meal[], month: Date): Map<number, Photo> {
  const best = new Map<number, Meal>();
  for (const meal of meals) {
    const at = new Date(meal.eatenAt);
    if (!meal.photo || at.getMonth() !== month.getMonth() || at.getFullYear() !== month.getFullYear()) continue;
    const current = best.get(at.getDate());
    if (!current || isBigger(meal, current)) best.set(at.getDate(), meal);
  }
  return new Map([...best].map(([day, meal]) => [day, meal.photo!]));
}

/** Whether a meal has more calories than another, or is newer if they tie. */
export function isBigger(a: Meal, b: Meal) {
  return a.totals.kcal === b.totals.kcal
    ? new Date(a.eatenAt).getTime() > new Date(b.eatenAt).getTime()
    : a.totals.kcal > b.totals.kcal;
}

/** The month as weeks starting on Monday; null where a square belongs to another month. */
export function monthWeeks(month: Date): (number | null)[][] {
  const first = startOfMonth(month);
  const blanks = (first.getDay() + 6) % 7;
  const days = getDaysInMonth(first);
  const weeks: (number | null)[][] = [];
  for (let start = 1 - blanks; start <= days; start += 7) {
    weeks.push(Array.from({ length: 7 }, (_, i) => (start + i >= 1 && start + i <= days ? start + i : null)));
  }
  return weeks;
}

/** API range for the whole month the day is in. */
export function monthRange(day: Date) {
  const from = startOfMonth(day);
  return { from: from.toISOString(), to: addDays(from, getDaysInMonth(from)).toISOString() };
}
