/**
 * Run with `pnpm test` (Node's built-in test runner; no extra dependencies).
 * Fixtures are the 14 Dec 2026 day that showed 1,453 kcal next to 147 g protein / 306 g carbs.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Meal, SupplementIntake } from '@/api/generated/model';

import {
  checkEnergy,
  dayTotals,
  formTotals,
  nutrientSchema,
  portionOf,
  rescale,
  sumMeals,
  type MaybeNutrients,
  type NutrientText,
} from './nutrition.ts';

// ---- Fixtures ----

type ItemData = { name: string; kcal: number | null; p: number | null; c: number | null; f: number | null; fib: number | null };

/** A meal as the API returns it: items plus the server's totals for those items. */
function meal(name: string, items: ItemData[]): Meal {
  const totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, itemsMissingKcal: 0 };
  for (const it of items) {
    if (it.kcal == null) totals.itemsMissingKcal++;
    else totals.kcal += it.kcal;
    totals.proteinG += it.p ?? 0;
    totals.carbsG += it.c ?? 0;
    totals.fatG += it.f ?? 0;
    totals.fiberG += it.fib ?? 0;
  }
  return {
    name,
    items: items.map((it) => ({
      name: it.name,
      kcal: it.kcal,
      proteinG: it.p,
      carbsG: it.c,
      fatG: it.f,
      fiberG: it.fib,
    })),
    totals,
  } as unknown as Meal;
}

function intake(category: string, n: MaybeNutrients): SupplementIntake {
  return { category, ...n } as unknown as SupplementIntake;
}

const oatMeal = meal('Oat Meal', [
  { name: 'Oats', kcal: 190, p: 6.5, c: 33.5, f: 3.5, fib: 5 },
  { name: 'Cow Milk', kcal: 168, p: 8, c: 12, f: 8.75, fib: null },
  { name: 'Whey', kcal: 130, p: 24, c: 4, f: 2, fib: null },
]);
const sweetPotato = meal('Sweet Potato', [{ name: 'Sweet Potato', kcal: 152, p: 2.7, c: 35.4, f: 0.3, fib: 5 }]);
const egg = meal('Egg', [{ name: 'Egg', kcal: 106, p: 13.5, c: 0.9, f: 4.9, fib: 0 }]);
const paneerSalad = meal('Paneer Salad', [
  { name: 'Paneer', kcal: 624, p: 40, c: 8, f: 48, fib: 0 },
  { name: 'Tomato', kcal: 16, p: 0.8, c: 3.5, f: 0.2, fib: 1.1 },
  { name: 'Cucumber', kcal: 18, p: 0.8, c: 4.4, f: 0.1, fib: 0.6 },
  { name: 'Mother Dairy Curd', kcal: 49, p: 2.96, c: 4, f: 2.4, fib: null },
]);
const todaysMeals = [oatMeal, sweetPotato, egg, paneerSalad];

const creatine = intake('creatine', { kcal: 0, proteinG: null, carbsG: null, fatG: null, fiberG: null });
/** As stored: 48 g protein and 200 in the carbs box, calories left blank. */
const wheyAsStored = intake('whey', { kcal: null, proteinG: 48, carbsG: 200, fatG: null, fiberG: null });

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`);

const text = (n: Partial<NutrientText>): NutrientText => ({ kcal: '', proteinG: '', carbsG: '', fatG: '', fiberG: '', ...n });

// ---- Daily aggregation ----

describe('daily aggregation', () => {
  test('reproduces the dashboard from stored data', () => {
    const t = dayTotals(todaysMeals, [creatine, wheyAsStored]);
    assert.equal(t.kcal, 1453);
    near(t.proteinG, 147.26);
    near(t.carbsG, 305.7);
    near(t.fatG, 70.15);
    near(t.fiberG, 11.7);
    assert.equal(t.mealCount, 4);
  });

  test('foods alone agree with 4/4/9 — the gap is the supplement', () => {
    const food = sumMeals(todaysMeals);
    assert.equal(checkEnergy(food).kind, 'ok');
    assert.deepEqual(checkEnergy(wheyAsStored), { kind: 'missing', estimate: 992 });
  });

  test('flags supplements that add macros but no calories', () => {
    const t = dayTotals(todaysMeals, [creatine, wheyAsStored]);
    assert.equal(t.supplementsMissingKcal, 1);
    assert.equal(t.itemsMissingKcal, 0);
  });

  test('a supplement with no nutrition at all is not "missing calories"', () => {
    const blank = intake('creatine', { kcal: null, proteinG: null, carbsG: null, fatG: null, fiberG: null });
    assert.equal(dayTotals([], [blank]).supplementsMissingKcal, 0);
  });

  test('foods without calories are counted, not treated as known zeros', () => {
    const t = dayTotals([meal('Mystery', [{ name: 'Curry', kcal: null, p: 20, c: null, f: null, fib: null }])], []);
    assert.equal(t.itemsMissingKcal, 1);
    assert.equal(t.hasKcal, false);
  });

  test('empty day', () => {
    const t = dayTotals([], []);
    assert.equal(t.kcal, 0);
    assert.equal(t.hasKcal, false);
  });
});

// ---- Recipes ----

describe('recipes (meals with several foods)', () => {
  test("a meal counts its server totals once — never ingredients on top of the meal's total", () => {
    const t = dayTotals([oatMeal], []);
    assert.equal(t.kcal, 190 + 168 + 130);
    near(t.proteinG, 6.5 + 8 + 24);
  });

  test('form totals add every food while editing', () => {
    const t = formTotals([text({ kcal: '190', proteinG: '6,5' }), text({ kcal: '168', proteinG: '8' }), text({ proteinG: '24' })]);
    assert.equal(t.kcal, 358);
    near(t.proteinG, 38.5);
    assert.equal(t.missingKcal, 1);
  });

  test('form totals ignore half-typed numbers', () => {
    const t = formTotals([text({ kcal: '12a', proteinG: '-3' })]);
    assert.equal(t.kcal, 0);
    assert.equal(t.proteinG, 0);
    assert.equal(t.missingKcal, 1);
  });
});

// ---- Duplicate entries ----

describe('duplicate entries', () => {
  test('logging the same meal twice counts it twice (they are two entries)', () => {
    assert.equal(dayTotals([egg, egg], []).kcal, 212);
  });

  test('a food item and a supplement of the same thing are separate entries', () => {
    const wheyDose = intake('whey', { kcal: 130, proteinG: 24, carbsG: 4, fatG: 2, fiberG: null });
    const t = dayTotals([oatMeal], [wheyDose]);
    near(t.proteinG, 38.5 + 24);
  });
});

// ---- Serving size ----

describe('serving-size scaling', () => {
  const oats = text({ kcal: '230', proteinG: '8', carbsG: '40', fatG: '4', fiberG: '6' });

  test('doubling the amount doubles every number', () => {
    const p = portionOf('60', 'g', oats);
    assert.deepEqual(rescale(p, '120', 'g', oats), { kcal: '460', proteinG: '16', carbsG: '80', fatG: '8', fiberG: '12' });
  });

  test('typing 1 → 12 → 120 ends exactly at the scaled values (no drift)', () => {
    const p = portionOf('60', 'g', oats);
    let current = oats;
    for (const typed of ['1', '12', '120']) current = rescale(p, typed, 'g', current);
    assert.equal(current.kcal, '460');
    assert.equal(current.proteinG, '16');
  });

  test('half a serving rounds kcal to whole numbers and grams to 0.1', () => {
    const p = portionOf('1', 'serving', text({ kcal: '155', proteinG: '12.5' }));
    assert.deepEqual(rescale(p, '0.5', 'serving', text({})), text({ kcal: '78', proteinG: '6.3' }));
  });

  test('back to the original amount restores the exact entered values', () => {
    const milk = text({ kcal: '168', fatG: '8.75' });
    const p = portionOf('250', 'g', milk);
    const doubled = rescale(p, '500', 'g', milk);
    assert.equal(rescale(p, '250', 'g', doubled).fatG, '8.75');
  });

  test('a different unit never scales (g ↔ ml ↔ cup are not convertible)', () => {
    const p = portionOf('250', 'ml', oats);
    assert.equal(rescale(p, '2', 'cup', oats), oats);
  });

  test('blank or invalid amounts leave the numbers alone', () => {
    const p = portionOf('60', 'g', oats);
    assert.equal(rescale(p, '', 'g', oats), oats);
    assert.equal(rescale(p, '0', 'g', oats), oats);
    assert.equal(rescale(p, 'abc', 'g', oats), oats);
  });

  test('values never entered stay blank', () => {
    const p = portionOf('60', 'g', text({ kcal: '230' }));
    assert.equal(rescale(p, '120', 'g', text({ kcal: '230' })).proteinG, '');
  });

  test('no portion without a valid amount', () => {
    assert.equal(portionOf('', 'g', oats), null);
    assert.equal(rescale(null, '120', 'g', oats), oats);
  });

  test('a supplement dose scales the same way (1 → 2 scoops)', () => {
    const whey = text({ kcal: '130', proteinG: '24' });
    assert.deepEqual(rescale(portionOf('1', 'scoop', whey), '2', 'scoop', whey), text({ kcal: '260', proteinG: '48' }));
  });
});

// ---- Calories vs. macros ----

describe('energy check', () => {
  test("every food logged today passes", () => {
    for (const m of todaysMeals)
      for (const it of m.items) assert.equal(checkEnergy(it).kind, 'ok', it.name);
  });

  test('accepts labels where carbs exclude fiber (EU: fiber ≈ 2 kcal/g)', () => {
    // 10 g protein, 50 g carbs, 5 g fat, 10 g fiber: 40 + 200 + 45 + 20 = 305 kcal.
    assert.equal(checkEnergy({ kcal: 305, proteinG: 10, carbsG: 50, fatG: 5, fiberG: 10 }).kind, 'ok');
  });

  test('accepts labels where carbs include fiber at 0 kcal', () => {
    // 40 + 4 × (50 − 10) + 45 = 245 kcal.
    assert.equal(checkEnergy({ kcal: 245, proteinG: 10, carbsG: 50, fatG: 5, fiberG: 10 }).kind, 'ok');
  });

  test('flags calories far below the macros (a number in the wrong box)', () => {
    assert.deepEqual(checkEnergy({ kcal: 200, proteinG: 48, carbsG: 200, fatG: null, fiberG: null }), {
      kind: 'low',
      estimate: 992,
    });
  });

  test('flags calories far above the macros', () => {
    assert.equal(checkEnergy({ kcal: 900, proteinG: 24, carbsG: 4, fatG: 2, fiberG: null }).kind, 'high');
  });

  test('calories above the macros are fine while one of them is blank', () => {
    assert.equal(checkEnergy({ kcal: 320, proteinG: 18.5, carbsG: null, fatG: null, fiberG: null }).kind, 'ok');
  });

  test('small foods get at least 20 kcal of slack for label rounding', () => {
    assert.equal(checkEnergy({ kcal: 0, proteinG: 0.5, carbsG: 3, fatG: 0.2, fiberG: 1 }).kind, 'ok');
  });

  test('no macros → nothing to check', () => {
    assert.equal(checkEnergy({ kcal: 0, proteinG: null, carbsG: null, fatG: null, fiberG: null }).kind, 'ok');
  });
});

// ---- Validation ----

describe('validation limits', () => {
  test('catches typo-sized values', () => {
    assert.equal(nutrientSchema('kcal').safeParse('23000').success, false);
    assert.equal(nutrientSchema('carbsG').safeParse('2000').success, false);
    assert.equal(nutrientSchema('kcal').safeParse('12.5').success, false);
  });

  test('accepts blanks, commas and realistic values', () => {
    assert.deepEqual(nutrientSchema('kcal').safeParse('').data, null);
    assert.equal(nutrientSchema('proteinG').safeParse('8,75').data, 8.75);
    assert.equal(nutrientSchema('kcal').safeParse('624').data, 624);
  });
});
