import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import type { RecipeSummary } from '@/api/generated/model';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { FAILURE_COPY, formatServings } from '@/lib/recipes';

import { AppText } from './app-text';
import { Icon } from './icon';
import { photoSource } from './meal-photo';
import { Skeleton } from './skeleton';
import { StateMessage } from './state-message';

type Props = {
  recipes: RecipeSummary[] | undefined;
  pending: boolean;
  error: unknown;
  retry: () => void;
};

/** The Saved tab's recipes: imported from reels, newest first. */
export function RecipeList({ recipes, pending, error, retry }: Props) {
  const router = useRouter();
  const importRecipe = () => router.push('/import-recipe');

  if (pending) {
    return (
      <View style={styles.list}>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} height={88} rounded={radius.lg} />
        ))}
      </View>
    );
  }
  if (error || !recipes) {
    return (
      <StateMessage
        title="Couldn’t load recipes"
        description={describeError(error)}
        action={{ label: 'Try again', icon: 'refresh', onPress: retry }}
      />
    );
  }
  if (recipes.length === 0) {
    return (
      <StateMessage
        title="No recipes yet"
        description="Share a cooking reel from Instagram to potatoes, and we’ll turn it into a recipe with nutrition you can log."
        action={{ label: 'Import a recipe', icon: 'recipe', onPress: importRecipe }}
      />
    );
  }
  return (
    <View style={styles.list}>
      {recipes.map((r) => (
        <RecipeCard key={r.id} recipe={r} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: r.id } })} />
      ))}
    </View>
  );
}

function RecipeCard({ recipe, onPress }: { recipe: RecipeSummary; onPress: () => void }) {
  const ready = recipe.status === 'ready';
  const kcal =
    ready && recipe.totals.itemsMissingKcal === 0
      ? `${formatNumber(Math.round(recipe.totals.kcal / recipe.servings))} kcal each`
      : null;
  const subtitle =
    recipe.status === 'processing'
      ? 'Reading the video…'
      : recipe.status === 'failed'
        ? FAILURE_COPY[recipe.failure ?? 'error'].title
        : [formatServings(recipe.servings), kcal, recipe.source?.author ? `@${recipe.source.author}` : null]
            .filter(Boolean)
            .join(' · ');
  const title = ready ? recipe.title : 'Recipe import';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      {recipe.cover ? (
        <Image source={photoSource(recipe.cover)} style={styles.thumb} contentFit="cover" accessible={false} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Icon name={ready ? 'recipe' : 'video'} size={22} color="textTertiary" />
        </View>
      )}
      <View style={styles.text}>
        <AppText variant="heading" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="caption" color={recipe.status === 'failed' ? 'danger' : 'textSecondary'} numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
});
