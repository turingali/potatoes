import { format } from 'date-fns';

import type { Meal, Recipe, SupplementIntake, TavernPost } from '@/api/generated/model';

import { formatAmount, MEAL_TYPE_LABELS, type MealType } from './meals';
import { dayTotals } from './nutrition';
import { dayMealsToShow, knownNumbers, type ShareNumbers } from './share-cards';

/** A photo to draw on a card. With a `cacheKey`, it's one the app has already downloaded. */
export type SharePhoto = { uri: string; cacheKey?: string };

/** What the share cards show, whether it came from a meal, a Tavern dish or a recipe. */
export type ShareDish = {
  from: 'meal' | 'tavern' | 'recipe';
  name: string;
  /** Under the name: when it was eaten, or how many it serves. */
  detail: string;
  photo: SharePhoto | null;
  /** For one serving. Null when nothing is known. */
  numbers: ShareNumbers | null;
  /** The day it was eaten, for the card with the whole day. */
  day?: Date;
  recipe?: { about: string; ingredients: string[] };
};

/** One of the day's meals on the "My day" card. */
export type DayPhoto = { id: string; label: string; photo: SharePhoto };

export type ShareDay = { date: Date; photos: DayPhoto[]; kcal: number; partial: boolean };

const fromServer = (photo: { id: string; url: string }): SharePhoto => ({ uri: photo.url, cacheKey: photo.id });

/** "Tuesday lunch" */
export function whenEaten(at: Date, mealType: MealType) {
  return `${format(at, 'EEEE')} ${MEAL_TYPE_LABELS[mealType].toLowerCase()}`;
}

export function dishFromPost(post: TavernPost, uploading?: { uri: string }): ShareDish {
  const at = new Date(post.eatenAt);
  return {
    from: 'tavern',
    name: post.name,
    detail: post.tavernOnly ? `by @${post.cook.username}` : whenEaten(at, post.mealType as MealType),
    photo: uploading ? { uri: uploading.uri } : post.photo ? fromServer(post.photo) : null,
    numbers: knownNumbers({ ...post.totals, partial: post.totals.itemsMissingKcal > 0 }),
    day: post.tavernOnly ? undefined : at,
  };
}

/** `cookName` is yours, for a recipe you wrote. */
export function dishFromRecipe(recipe: Recipe, cookName?: string | null): ShareDish {
  const cover = recipe.cover ?? recipe.images[0];
  const { kcal, proteinG, carbsG, fatG, fiberG } = recipe.totals;
  const per = recipe.servings;
  const author = recipe.written ? cookName : recipe.source?.author;
  return {
    from: 'recipe',
    name: recipe.title,
    detail: `Serves ${per}`,
    photo: cover ? fromServer(cover) : null,
    numbers: knownNumbers({ kcal: kcal / per, proteinG: proteinG / per, carbsG: carbsG / per, fatG: fatG / per, fiberG: fiberG / per, partial: recipe.totals.itemsMissingKcal > 0 }),
    recipe: {
      about: [
        `Serves ${per}`,
        recipe.steps.length > 0 && `${recipe.steps.length} ${recipe.steps.length === 1 ? 'step' : 'steps'}`,
        author && `by ${/^[A-Za-z0-9._]{1,30}$/.test(author) ? '@' : ''}${author}`,
      ]
        .filter(Boolean)
        .join(' · '),
      ingredients: recipe.ingredients.map((i) => (i.toTaste ? i.name : `${formatAmount(i.amount, i.unit)} ${i.name}`)),
    },
  };
}

/** Null when fewer than two of the day's meals have a photo, which would only be the dish again. */
export function dayToShare(date: Date, meals: Meal[], intakes: SupplementIntake[]): ShareDay | null {
  const shown = dayMealsToShow(meals);
  if (shown.length < 2) return null;
  const total = dayTotals(meals, intakes);
  return {
    date,
    photos: shown.map((m) => ({ id: m.id, label: MEAL_TYPE_LABELS[m.mealType as MealType], photo: fromServer(m.photo) })),
    kcal: Math.round(total.kcal),
    partial: total.itemsMissingKcal > 0 || total.supplementsMissingKcal > 0,
  };
}
