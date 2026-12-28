import { FOOD_SPRITES } from './food-sprites.ts';
import { RULES } from './ingredient-sprite.ts';

/** What the server needs to draw ingredients on shared recipe pages. See scripts/make-share-art.ts. */
export const shareArt = () => JSON.stringify({ rules: RULES, sprites: FOOD_SPRITES }, null, 1) + '\n';
