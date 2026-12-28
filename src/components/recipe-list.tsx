import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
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
import { radius, spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { FAILURE_COPY, formatServings, WRITTEN_FAILURE_COPY } from '@/lib/recipes';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { GentleError } from './gentle-error';
import { AddRow, ListGroup, ListRow } from './list-group';
import { photoSource } from './meal-photo';
import { Skeleton } from './skeleton';
import { Sketch } from './hand-drawn';

type Props = {
  recipes: RecipeSummary[] | undefined;
  pending: boolean;
  error: unknown;
  retry: () => void;
  onAdd: () => void;
};

const THUMB = 44;

/** The Saved tab's recipes, newest first, in one grouped list. */
export function RecipeList({ recipes, pending, error, retry, onAdd }: Props) {
  const styles = useStyles();
  const router = useRouter();

  if (pending) {
    return (
      <ListGroup inset={spacing.lg + THUMB + spacing.md}>
        {Array.from({ length: 3 }, (_, i) => (
          <View key={i} style={styles.skeletonRow}>
            <Skeleton height={THUMB} width={THUMB} rounded={radius.sm} />
            <View style={styles.skeletonText}>
              <Skeleton height={14} width="60%" rounded={radius.sm} />
              <Skeleton height={12} width="40%" rounded={radius.sm} />
            </View>
          </View>
        ))}
      </ListGroup>
    );
  }
  if (error || !recipes) {
    return (
      <GentleError plain title="Your recipes didn’t load" body="Pull down to refresh, or try again in a moment.">
        <Button label="Try again" icon="refresh" variant="secondary" compact onPress={retry} />
      </GentleError>
    );
  }
  if (recipes.length === 0) {
    return (
      <GentleError
        plain
        sketch="potato"
        title="No recipes yet"
        body="Write one the way you’d tell a friend, or share a cooking reel from Instagram to potatoes.">
        <Button label="New recipe" icon="recipe" compact onPress={onAdd} />
      </GentleError>
    );
  }
  return (
    <ListGroup inset={spacing.lg + THUMB + spacing.md}>
      {recipes.map((r) => (
        <RecipeRow
          key={r.id}
          recipe={r}
          onPress={() =>
            router.push({ pathname: r.status === 'ready' ? '/recipe/[id]' : '/import-recipe', params: { id: r.id } })
          }
        />
      ))}
      <AddRow label="New recipe" onPress={onAdd} />
    </ListGroup>
  );
}

function RecipeRow({ recipe, onPress }: { recipe: RecipeSummary; onPress: () => void }) {
  const styles = useStyles();
  const ready = recipe.status === 'ready';
  const cooking = recipe.status === 'processing';
  const perServing =
    ready && recipe.totals.itemsMissingKcal === 0
      ? `${formatNumber(Math.round(recipe.totals.kcal / recipe.servings))} kcal`
      : undefined;
  const title = ready ? recipe.title : cooking ? 'New recipe' : recipe.written ? 'Unfinished recipe' : 'Import paused';
  const status = cooking
    ? recipe.written
      ? 'Cooking… a few seconds'
      : 'Cooking… about a minute'
    : recipe.status === 'failed'
      ? (recipe.written ? WRITTEN_FAILURE_COPY : FAILURE_COPY)[recipe.failure ?? 'error'].title
      : [formatServings(recipe.servings), recipe.source?.author ? `@${recipe.source.author}` : recipe.written ? 'by you' : null]
          .filter(Boolean)
          .join(' · ');

  return (
    <ListRow
      leading={
        recipe.cover ? (
          <Image source={photoSource(recipe.cover)} style={styles.thumb} contentFit="cover" transition={120} accessible={false} />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Sketch name={cooking ? 'pot' : ready ? 'scroll' : 'potatoSad'} size={36} />
          </View>
        )
      }
      title={title}
      subtitle={
        <View style={styles.status}>
          {cooking ? <PulseDot /> : null}
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {status}
          </AppText>
        </View>
      }
      value={perServing}
      onPress={onPress}
      accessibilityLabel={[title, status, perServing ? `${perServing} per serving` : null].filter(Boolean).join(', ')}
    />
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
  flex: {
    flex: 1,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  skeletonText: {
    flex: 1,
    gap: spacing.sm,
  },
}));
