import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { RecipeSummary } from '@/api/generated/model';
import { colors, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { FAILURE_COPY, formatServings } from '@/lib/recipes';

import { AppText } from './app-text';
import { Button } from './button';
import { GentleError } from './gentle-error';
import { AddSlot, slotStyle } from './inventory-tabs';
import { photoSource } from './meal-photo';
import { PixelText, Sprite } from './pixel';
import { Skeleton } from './skeleton';

type Props = {
  recipes: RecipeSummary[] | undefined;
  pending: boolean;
  error: unknown;
  retry: () => void;
  onImport: () => void;
};

/** The Saved tab's recipes, as inventory slots: imported from reels, newest first. */
export function RecipeList({ recipes, pending, error, retry, onImport }: Props) {
  const router = useRouter();

  if (pending) {
    return Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={80} rounded={0} />);
  }
  if (error || !recipes) {
    return (
      <GentleError title="Your recipes didn’t load" body="Pull down to refresh, or try again in a moment.">
        <Button label="Try again" icon="refresh" variant="secondary" onPress={retry} />
      </GentleError>
    );
  }
  if (recipes.length === 0) {
    return (
      <GentleError
        sprite="potato"
        title="No recipes yet"
        body="Share a cooking reel from Instagram to potatoes. We’ll turn it into a recipe with nutrition, ready to save as a meal.">
        <Button label="Import a recipe" icon="recipe" onPress={onImport} />
      </GentleError>
    );
  }
  return (
    <>
      {recipes.map((r) => (
        <RecipeSlot key={r.id} recipe={r} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: r.id } })} />
      ))}
      <AddSlot label="Import a recipe" onPress={onImport} />
    </>
  );
}

function RecipeSlot({ recipe, onPress }: { recipe: RecipeSummary; onPress: () => void }) {
  const ready = recipe.status === 'ready';
  const cooking = recipe.status === 'processing';
  const kcal =
    ready && recipe.totals.itemsMissingKcal === 0
      ? `${formatNumber(Math.round(recipe.totals.kcal / recipe.servings))} kcal each`
      : null;
  const subtitle = cooking
    ? 'Cooking… about a minute'
    : recipe.status === 'failed'
      ? FAILURE_COPY[recipe.failure ?? 'error'].title
      : [formatServings(recipe.servings), kcal, recipe.source?.author ? `@${recipe.source.author}` : null]
          .filter(Boolean)
          .join(' · ');
  const title = ready ? recipe.title : cooking ? 'New recipe' : 'Import paused';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      style={({ pressed }) => [styles.slot, pressed && styles.pressed]}>
      {recipe.cover ? (
        <Image source={photoSource(recipe.cover)} style={styles.thumb} contentFit="cover" accessible={false} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Sprite name={cooking ? 'pot' : ready ? 'scroll' : 'potatoSad'} scale={3} />
        </View>
      )}
      <View style={styles.text}>
        {cooking ? (
          <PixelText size={10} bold color="wood">
            COOKING…
          </PixelText>
        ) : (
          <AppText variant="label" numberOfLines={2}>
            {title}
          </AppText>
        )}
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    ...slotStyle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  thumb: {
    width: 60,
    height: 60,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 2,
    borderColor: colors.border,
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
