import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { describeError } from '@/api/client';
import { useDeleteSavedMeal } from '@/api/generated/endpoints';
import { radius } from '@/constants/theme';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { removeUsualMeal } from '@/lib/removed-meals';
import { SAVED_MEALS_LIST_KEY } from '@/lib/query-client';
import { deleteSavedMealPhoto, savedMealPhoto } from '@/lib/saved-meal-photos';
import { themedStyles } from '@/lib/theme';
import type { UsualMeal } from '@/lib/usual-meals';

import { Button } from './button';
import { showAlert } from './dialog';
import { FoodPicture } from './food-picture';
import { FoodShelf, FoodShelfSkeleton, ShelfScreen, type Room } from './food-shelf';
import { GentleError } from './gentle-error';
import { ListRow } from './list-group';
import { MealIcon } from './meal-icon';
import { photoSource } from './meal-photo';

export const THUMB = 44;

type Props = {
  meals: UsualMeal[];
  pending: boolean;
  failed: boolean;
  refreshing: boolean;
  refresh: () => void;
};

/** What you usually eat, filled in from what you log. The one you eat most starts out big. */
export function UsualMealList({ meals, pending, failed, refreshing, refresh }: Props) {
  const router = useRouter();
  const confirmRemove = useRemoveMeal();
  const screen = { refreshing, onRefresh: refresh };

  const open = (again: string) => {
    const now = new Date();
    router.push({ pathname: '/log-meal', params: { again, date: toDayParam(now), mealType: mealTypeForTime(now) } });
  };

  if (pending) return <FoodShelfSkeleton {...screen} />;
  if (failed) {
    return (
      <ShelfScreen {...screen}>
        <GentleError plain title="Your meals didn’t load" body="Pull down to refresh, or try again in a moment.">
          <Button label="Try again" icon="refresh" variant="secondary" compact onPress={refresh} />
        </GentleError>
      </ShelfScreen>
    );
  }
  if (meals.length === 0) {
    return (
      <ShelfScreen {...screen}>
        <GentleError
          plain
          sketch="potato"
          title="No meals yet"
          body="Every meal you log shows up here by itself, so next time you don’t have to type it.">
          <Button label="Log a meal" icon="add" compact onPress={() => router.push('/log-meal')} />
        </GentleError>
      </ShelfScreen>
    );
  }
  return (
    <FoodShelf
      {...screen}
      note="Hold a meal to remove it"
      foods={meals.map((meal) => {
        const kcal = kcalOf(meal);
        return {
          key: meal.key,
          name: meal.name,
          detail: kcal,
          picture: (room) => <UsualMealPicture meal={meal} room={room} />,
          onOpen: () => open(meal.key),
          hold: { label: 'Remove from this list', onHold: () => confirmRemove(meal) },
          accessibilityLabel: `${meal.name}${kcal ? `, ${kcal}` : ''}`,
        };
      })}
    />
  );
}

function UsualMealPicture({ meal, room }: { meal: UsualMeal; room: Room }) {
  if (meal.photo) return <FoodPicture photo={meal.photo} room={room} />;
  const kept = meal.savedId ? savedMealPhoto(meal.savedId) : null;
  return kept ? <FoodPicture uploading={kept} room={room} /> : <MealIcon meal={meal} size={Math.min(room.width, room.height) * 0.75} />;
}

const kcalOf = (meal: UsualMeal) =>
  meal.totals.itemsMissingKcal < meal.items.length ? `${formatNumber(Math.round(meal.totals.kcal))} kcal` : undefined;

/** Asks, then takes a meal off the list. */
function useRemoveMeal() {
  const queryClient = useQueryClient();
  const remove = useDeleteSavedMeal();

  const removeSaved = (id: string) =>
    // Not mutate's own callbacks: removing another meal before this one is done would drop them.
    remove.mutateAsync({ id }).then(
      () => {
        deleteSavedMealPhoto(id);
        void queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
      },
      (e: unknown) => showAlert('Couldn’t remove it', describeError(e)),
    );
  return (meal: UsualMeal) => {
    // One that was never logged is only here, so it's deleted. The rest are just left out.
    const onlySaved = meal.times === 0 ? meal.savedId : null;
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
  };
}

/** One of them as a row, for picking from while typing. */
export function UsualMealRow({ meal, onPress }: { meal: UsualMeal; onPress: () => void }) {
  const styles = useStyles();
  const items = meal.items.map((i) => i.name).join(', ');
  const kcal = kcalOf(meal);
  const kept = !meal.photo && meal.savedId ? savedMealPhoto(meal.savedId) : null;
  const picture = meal.photo ? photoSource(meal.photo) : kept && { uri: kept.uri };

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
      accessibilityLabel={`Log ${meal.name}${kcal ? `, ${kcal}` : ''}: ${items}`}
      accessibilityHint="Logs it with the same numbers as last time"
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
}));
