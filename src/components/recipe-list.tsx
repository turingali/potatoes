import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { RecipeSummary } from '@/api/generated/model';
import { spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { FAILURE_COPY, formatServings, WRITTEN_FAILURE_COPY } from '@/lib/recipes';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { FoodPicture } from './food-picture';
import { FoodShelf, FoodShelfSkeleton, ShelfScreen, type Room } from './food-shelf';
import { GentleError } from './gentle-error';
import { Sketch } from './hand-drawn';

type Props = {
  recipes: RecipeSummary[] | undefined;
  pending: boolean;
  error: unknown;
  refreshing: boolean;
  refresh: () => void;
  onAdd: () => void;
};

/** The Saved tab's recipes. The newest starts out big. */
export function RecipeList({ recipes, pending, error, refreshing, refresh, onAdd }: Props) {
  const router = useRouter();
  const screen = { refreshing, onRefresh: refresh };

  if (pending) return <FoodShelfSkeleton {...screen} />;
  if (error || !recipes) {
    return (
      <ShelfScreen {...screen}>
        <GentleError plain title="Your recipes didn’t load" body="Pull down to refresh, or try again in a moment.">
          <Button label="Try again" icon="refresh" variant="secondary" compact onPress={refresh} />
        </GentleError>
      </ShelfScreen>
    );
  }
  if (recipes.length === 0) {
    return (
      <ShelfScreen {...screen}>
        <GentleError
          plain
          sketch="banana"
          title="No recipes yet"
          body="Write one the way you’d tell a friend, or share a cooking reel from Instagram to potatoes.">
          <Button label="New recipe" icon="recipe" compact onPress={onAdd} />
        </GentleError>
      </ShelfScreen>
    );
  }
  return (
    <FoodShelf
      {...screen}
      foods={recipes.map((recipe) => {
        const { title, status } = wordsFor(recipe);
        return {
          key: recipe.id,
          name: title,
          detail: recipe.status === 'processing' ? <Cooking status={status} /> : status,
          picture: (room) => <RecipePicture recipe={recipe} room={room} />,
          onOpen: () =>
            router.push({
              pathname: recipe.status === 'ready' ? '/recipe/[id]' : '/import-recipe',
              params: { id: recipe.id },
            }),
          accessibilityLabel: `${title}, ${status}`,
        };
      })}
    />
  );
}

function RecipePicture({ recipe, room }: { recipe: RecipeSummary; room: Room }) {
  if (recipe.cover) return <FoodPicture photo={recipe.cover} room={room} />;
  const sketch = recipe.status === 'processing' ? 'pot' : recipe.status === 'ready' ? 'scroll' : 'bananaSad';
  return <Sketch name={sketch} size={Math.min(room.width, room.height) * 0.75} />;
}

function wordsFor(recipe: RecipeSummary): { title: string; status: string } {
  if (recipe.status === 'processing') {
    return { title: 'New recipe', status: recipe.written ? 'Cooking… a few seconds' : 'Cooking… about a minute' };
  }
  if (recipe.status === 'failed') {
    return {
      title: recipe.written ? 'Unfinished recipe' : 'Import paused',
      status: (recipe.written ? WRITTEN_FAILURE_COPY : FAILURE_COPY)[recipe.failure ?? 'error'].title,
    };
  }
  const perServing =
    recipe.totals.itemsMissingKcal === 0 ? `${formatNumber(Math.round(recipe.totals.kcal / recipe.servings))} kcal each` : null;
  return { title: recipe.title, status: [formatServings(recipe.servings), perServing].filter(Boolean).join(' · ') };
}

function Cooking({ status }: { status: string }) {
  const styles = useStyles();
  return (
    <View style={styles.status}>
      <PulseDot />
      <AppText variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {status}
      </AppText>
    </View>
  );
}

/** A small dot that breathes while a recipe is cooking. Still under Reduce Motion. */
function PulseDot() {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(1);
  useEffect(() => {
    if (!reduceMotion) t.value = withRepeat(withTiming(0.35, { duration: 700 }), -1, true);
  }, [reduceMotion, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value }));
  return <Animated.View style={[styles.dot, style]} />;
}

const useStyles = themedStyles((colors) => ({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
}));
