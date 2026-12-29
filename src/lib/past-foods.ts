import type { Item, Meal } from '@/api/generated/model';

const keyOf = (name: string) => name.trim().toLowerCase();

/** Every food in these meals once, with the numbers from the last time. The ones eaten most come first. */
export function pastFoods(meals: Pick<Meal, 'eatenAt' | 'items'>[]): Item[] {
  const newestFirst = [...meals].sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt));
  const foods = new Map<string, { item: Item; times: number }>();
  for (const item of newestFirst.flatMap((m) => m.items)) {
    const known = foods.get(keyOf(item.name));
    if (known) known.times += 1;
    else foods.set(keyOf(item.name), { item, times: 1 });
  }
  return [...foods.values()].sort((a, b) => b.times - a.times).map((f) => f.item);
}
