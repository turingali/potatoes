import { startOfDay } from 'date-fns';

import type { Meal, SupplementIntake } from '@/api/generated/model';

import { isBigger } from './calendar.ts';

export type HistoryDay = { day: Date; meals: Meal[]; intakes: SupplementIntake[] };

const newest = (a: string, b: string) => new Date(b).getTime() - new Date(a).getTime();

/** Newest first, days and what's in them; only days with meals or supplements. */
export function groupByDay(meals: Meal[], intakes: SupplementIntake[]): HistoryDay[] {
  const byDay = new Map<number, HistoryDay>();
  const on = (iso: string) => {
    const day = startOfDay(new Date(iso));
    const found = byDay.get(day.getTime()) ?? { day, meals: [], intakes: [] };
    byDay.set(day.getTime(), found);
    return found;
  };
  for (const m of meals) on(m.eatenAt).meals.push(m);
  for (const i of intakes) on(i.takenAt).intakes.push(i);
  return [...byDay.values()]
    .map((d) => ({
      day: d.day,
      meals: d.meals.sort((a, b) => newest(a.eatenAt, b.eatenAt)),
      intakes: d.intakes.sort((a, b) => newest(a.takenAt, b.takenAt)),
    }))
    .sort((a, b) => b.day.getTime() - a.day.getTime());
}

/** The meal whose picture stands for the day: the biggest with a photo, the same as in the calendar, or else the biggest. */
export function mainMeal(meals: Meal[]): Meal | undefined {
  const photographed = meals.filter((m) => m.photo);
  return (photographed.length ? photographed : meals).reduce<Meal | undefined>(
    (best, m) => (!best || isBigger(m, best) ? m : best),
    undefined,
  );
}
