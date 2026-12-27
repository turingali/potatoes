/**
 * The game layer: streak tiers, daily buffs, the hotbar and the weekly boss.
 * Everything here is derived from meals and supplement intakes — nothing extra is stored.
 */
import { addDays, differenceInMinutes, getISOWeek, isAfter, isSameDay, startOfDay, startOfWeek } from 'date-fns';

import type { Meal, SupplementIntake } from '@/api/generated/model';
import {
  DAILY_FIBER_GOAL,
  DAILY_KCAL_GOAL,
  DAILY_PROTEIN_GOAL,
} from '@/constants/goals';
import { formatNumber, isFoodPhoto, toDayParam } from '@/lib/meals';
import { dayTotals, type DayTotals } from '@/lib/nutrition';

// ---- Totals ----

/** Totals per local day, keyed yyyy-MM-dd. */
export function totalsByDay(meals: Meal[], intakes: SupplementIntake[]) {
  const mealsByDay = new Map<string, Meal[]>();
  const intakesByDay = new Map<string, SupplementIntake[]>();
  for (const m of meals) push(mealsByDay, toDayParam(new Date(m.eatenAt)), m);
  for (const i of intakes) push(intakesByDay, toDayParam(new Date(i.takenAt)), i);

  const days = new Map<string, DayTotals>();
  for (const key of new Set([...mealsByDay.keys(), ...intakesByDay.keys()])) {
    days.set(key, dayTotals(mealsByDay.get(key) ?? [], intakesByDay.get(key) ?? []));
  }
  return days;
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

// ---- Streak & tiers ----

/**
 * Days in a row with at least one meal logged, ending today.
 * Today not logged yet doesn't break it — the streak counts back from yesterday.
 */
export function currentStreak(byDay: Map<string, DayTotals>, today = new Date()): number {
  const logged = (d: Date) => (byDay.get(toDayParam(d))?.mealCount ?? 0) > 0;
  let day = startOfDay(today);
  if (!logged(day)) day = addDays(day, -1);
  let streak = 0;
  while (logged(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export type Tier = {
  name: string;
  /** Streak days needed. */
  min: number;
};

export const TIERS: Tier[] = [
  { name: 'Copper', min: 1 },
  { name: 'Iron', min: 3 },
  { name: 'Silver', min: 7 },
  { name: 'Gold', min: 14 },
  { name: 'Platinum', min: 30 },
];

export function tierFor(streak: number) {
  const index = TIERS.findLastIndex((t) => streak >= t.min);
  return { tier: TIERS[index] ?? null, next: TIERS[index + 1] ?? null };
}

// ---- Buffs ----

/**
 * Goal check on the rounded value — the same number the summary shows.
 * Otherwise 119.6 g displays as "120" but doesn't count.
 */
export function reached(value: number, goal: number): boolean {
  return Math.round(value) >= goal;
}

export type BuffSketch = 'paneer' | 'leaf' | 'target' | 'bolt' | 'shield' | 'heart' | 'spark';

export type Buff = {
  id: string;
  name: string;
  sketch: BuffSketch;
  active: boolean;
  /** Where you are vs. what earns it, e.g. "84 / 120 g protein". */
  progress: string;
};

/** Listed in this order, right after Protein Up. */
const SUPPLEMENT_BUFFS: Record<string, { name: string; sketch: BuffSketch }> = {
  creatine: { name: 'Charged', sketch: 'bolt' },
  whey: { name: 'Recovery', sketch: 'heart' },
  multivitamin: { name: 'Shielded', sketch: 'shield' },
  omega3: { name: 'Sharp', sketch: 'spark' },
  vitamin: { name: 'Vital', sketch: 'heart' },
  other: { name: 'Boosted', sketch: 'spark' },
};
const SUPPLEMENT_ORDER = Object.keys(SUPPLEMENT_BUFFS);

/** Balanced = within this band of the calorie goal. */
const BALANCED_LOW = 0.9;
const BALANCED_HIGH = 1.05;

type StackItem = { category: string; categoryName: string };

/**
 * Order: Protein Up → one buff per supplement type (Charged, Recovery…) → Gut Guard → Balanced.
 * Goal buffs always show; supplement buffs show for types in your stack (or taken that day),
 * faded until taken.
 */
export function buffsFor(totals: DayTotals, intakes: SupplementIntake[], stack: StackItem[] = []): Buff[] {
  const low = Math.round(DAILY_KCAL_GOAL * BALANCED_LOW);
  const high = Math.round(DAILY_KCAL_GOAL * BALANCED_HIGH);
  const kcal = Math.round(totals.kcal);

  const protein: Buff = {
    id: 'protein',
    name: 'Protein Up',
    sketch: 'paneer',
    active: reached(totals.proteinG, DAILY_PROTEIN_GOAL),
    progress: `${Math.round(totals.proteinG)} / ${DAILY_PROTEIN_GOAL} g protein`,
  };

  const taken = new Set(intakes.map((i) => i.category));
  const typeNames = new Map<string, string>();
  for (const s of stack) typeNames.set(s.category, s.categoryName);
  for (const c of taken) if (!typeNames.has(c)) typeNames.set(c, c);
  const rank = (c: string) => {
    const i = SUPPLEMENT_ORDER.indexOf(c);
    return i === -1 ? SUPPLEMENT_ORDER.length : i;
  };
  const supplements: Buff[] = [...typeNames.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([category, typeName]) => ({
      id: `supp-${category}`,
      ...(SUPPLEMENT_BUFFS[category] ?? SUPPLEMENT_BUFFS.other),
      active: taken.has(category),
      progress: `Take your ${typeName.toLowerCase()}`,
    }));

  const fiber: Buff = {
    id: 'fiber',
    name: 'Gut Guard',
    sketch: 'leaf',
    active: reached(totals.fiberG, DAILY_FIBER_GOAL),
    progress: `${Math.round(totals.fiberG)} / ${DAILY_FIBER_GOAL} g fiber`,
  };

  const balanced: Buff = {
    id: 'balanced',
    name: 'Balanced',
    sketch: 'target',
    active: kcal >= low && kcal <= high,
    progress:
      kcal > high
        ? `${formatNumber(kcal)} kcal · over ${formatNumber(high)}`
        : `${formatNumber(kcal)} / ${formatNumber(low)}–${formatNumber(high)} kcal`,
  };

  return [protein, ...supplements, fiber, balanced];
}

/** Buffs last until midnight. */
export function timeLeftToday(now = new Date()): string {
  const minutes = Math.max(differenceInMinutes(addDays(startOfDay(now), 1), now), 0);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

// ---- Hotbar ----

export type HotbarEntry = {
  key: string;
  name: string;
  /** Times logged in the window. */
  count: number;
  /** Most recent time it was logged — re-logging copies its foods. */
  latest: Meal;
};

/** Most-logged meals (by name), most frequent first, ties to the most recent. */
export function hotbarEntries(meals: Meal[], limit = 6): HotbarEntry[] {
  const byName = new Map<string, HotbarEntry>();
  for (const m of meals) {
    if (isFoodPhoto(m)) continue;
    const key = m.name.trim().toLowerCase();
    const entry = byName.get(key);
    if (!entry) {
      byName.set(key, { key, name: m.name.trim(), count: 1, latest: m });
    } else {
      entry.count += 1;
      if (isAfter(new Date(m.eatenAt), new Date(entry.latest.eatenAt))) entry.latest = m;
    }
  }
  return [...byName.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        new Date(b.latest.eatenAt).getTime() - new Date(a.latest.eatenAt).getTime(),
    )
    .slice(0, limit);
}

// ---- Weekly boss ----

const BOSSES = [
  { name: 'Snack Goblin' },
  { name: 'Sugar Wraith' },
  { name: 'Midnight Muncher' },
  { name: 'Takeaway Titan' },
];

/** Hit days needed to defeat the week's boss. */
export const BOSS_MAX_HP = 5;

export type BossDay = { date: Date; state: 'hit' | 'miss' | 'today' | 'future' };

/** One boss per week (Mon–Sun). Each day you hit your protein goal deals one hit. */
export function weeklyBoss(byDay: Map<string, DayTotals>, today = new Date()) {
  const start = startOfWeek(today, { weekStartsOn: 1 });
  const boss = BOSSES[getISOWeek(today) % BOSSES.length];
  const days: BossDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const hit = reached(byDay.get(toDayParam(date))?.proteinG ?? 0, DAILY_PROTEIN_GOAL);
    if (hit) return { date, state: 'hit' };
    if (isSameDay(date, today)) return { date, state: 'today' };
    return { date, state: isAfter(date, today) ? 'future' : 'miss' };
  });
  const hits = days.filter((d) => d.state === 'hit').length;
  const hp = Math.max(BOSS_MAX_HP - hits, 0);
  return { ...boss, hp, maxHp: BOSS_MAX_HP, days, defeated: hp === 0 };
}
