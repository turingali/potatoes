import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { describeError } from '@/api/client';
import { useDeleteSavedMeal } from '@/api/generated/endpoints';
import { radius, spacing } from '@/constants/theme';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { removeUsualMeal } from '@/lib/removed-meals';
import { SAVED_MEALS_LIST_KEY } from '@/lib/query-client';
import { deleteSavedMealPhoto, savedMealPhoto } from '@/lib/saved-meal-photos';
import { themedStyles } from '@/lib/theme';
import type { UsualMeal } from '@/lib/usual-meals';

import { AppText } from './app-text';
import { Button } from './button';
import { showAlert } from './dialog';
import { GentleError } from './gentle-error';
import { ListGroup, ListRow } from './list-group';
import { MealIcon } from './meal-icon';
import { photoSource } from './meal-photo';
import { Skeleton } from './skeleton';

export const THUMB = 44;

type Props = {
  meals: UsualMeal[];
  pending: boolean;
  failed: boolean;
  retry: () => void;
};

/** What you usually eat, filled in from what you log. Tap one to open it, ready to log. */
export function UsualMealList({ meals, pending, failed, retry }: Props) {
  const styles = useStyles();
  const router = useRouter();

  const open = (again: string) => {
    const now = new Date();
    router.push({ pathname: '/log-meal', params: { again, date: toDayParam(now), mealType: mealTypeForTime(now) } });
  };

  if (pending) {
    return (
      <ListGroup>
        {Array.from({ length: 3 }, (_, i) => (
          <View key={i} style={styles.skeletonRow}>
            <Skeleton height={14} width="55%" rounded={radius.sm} />
            <Skeleton height={12} width="80%" rounded={radius.sm} />
          </View>
        ))}
      </ListGroup>
    );
  }
  if (failed) {
    return (
      <GentleError plain title="Your meals didn’t load" body="Pull down to refresh, or try again in a moment.">
        <Button label="Try again" icon="refresh" variant="secondary" compact onPress={retry} />
      </GentleError>
    );
  }
  if (meals.length === 0) {
    return (
      <GentleError
        plain
        sketch="potato"
        title="No meals yet"
        body="Every meal you log shows up here by itself, so next time you don’t have to type it.">
        <Button label="Log a meal" icon="add" compact onPress={() => router.push('/log-meal')} />
      </GentleError>
    );
  }
  return (
    <View style={styles.list}>
      <ListGroup inset={spacing.lg + THUMB + spacing.md}>
        {meals.map((meal) => (
          <UsualMealRow key={meal.key} meal={meal} onPress={() => open(meal.key)} removable />
        ))}
      </ListGroup>
      <AppText variant="caption" color="textSecondary" style={styles.hint}>
        Hold a meal to remove it
      </AppText>
    </View>
  );
}

type RowProps = {
  meal: UsualMeal;
  onPress: () => void;
  /** Holding it offers to take it off the list. */
  removable?: boolean;
};

export function UsualMealRow({ meal, onPress, removable }: RowProps) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const remove = useDeleteSavedMeal();

  const items = meal.items.map((i) => i.name).join(', ');
  const hasKcal = meal.totals.itemsMissingKcal < meal.items.length;
  const kcal = hasKcal ? `${formatNumber(Math.round(meal.totals.kcal))} kcal` : undefined;
  const kept = !meal.photo && meal.savedId ? savedMealPhoto(meal.savedId) : null;
  const picture = meal.photo ? photoSource(meal.photo) : kept && { uri: kept.uri };

  /** One that was never logged is only here, so it's deleted. The rest are just left out. */
  const onlySaved = meal.times === 0 ? meal.savedId : null;
  const removeSaved = (id: string) =>
    remove.mutate(
      { id },
      {
        onSuccess: () => {
          deleteSavedMealPhoto(id);
          void queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
        },
        onError: (e) => showAlert('Couldn’t remove it', describeError(e)),
      },
    );
  const confirmRemove = () =>
    showAlert(
      `Remove “${meal.name}” from this list?`,
      onlySaved
        ? 'You haven’t logged it in the past year, so it’s only in this list.'
        : 'The days you ate it stay as they are. It comes back if you log it again.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => (onlySaved ? removeSaved(onlySaved) : removeUsualMeal(meal)),
        },
      ],
    );

  return (
    <ListRow
      leading={
        picture ? (
          <Image source={picture} style={styles.thumb} contentFit="cover" transition={120} accessible={false} />
        ) : (
          <View style={styles.thumb}>
            <MealIcon meal={meal} size={36} />
          </View>
        )
      }
      title={meal.name}
      subtitle={items}
      value={kcal}
      onPress={onPress}
      accessibilityLabel={`${removable ? '' : 'Log '}${meal.name}${kcal ? `, ${kcal}` : ''}: ${items}`}
      accessibilityHint={removable ? 'Opens it ready to log' : 'Logs it with the same numbers as last time'}
      hold={removable ? { label: 'Remove from this list', onHold: confirmRemove } : undefined}
    />
  );
}

const useStyles = themedStyles((colors) => ({
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  list: {
    gap: spacing.md,
  },
  hint: {
    textAlign: 'center',
  },
  skeletonRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
}));
