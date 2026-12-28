import { useRouter } from 'expo-router';
import { View } from 'react-native';

import type { RecipeSummary, SavedMeal } from '@/api/generated/model';
import { spacing } from '@/constants/theme';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';

import { Button } from './button';
import { GentleError } from './gentle-error';
import { LoadingGrid, SavedGrid, SavedTile } from './saved-grid';

type Props = {
  meals?: SavedMeal[];
  recipes?: RecipeSummary[];
  pending: boolean;
  failed: boolean;
  retry: () => void;
};

/** Your saved meals, with loading, error and empty states. */
export function SavedMealList({ meals, recipes, pending, failed, retry }: Props) {
  const router = useRouter();

  const create = () => router.push('/saved-meal');
  const edit = (s: SavedMeal) => router.push({ pathname: '/saved-meal', params: { id: s.id } });
  const log = (s: SavedMeal) => {
    const now = new Date();
    router.push({
      pathname: '/log-meal',
      params: { savedId: s.id, date: toDayParam(now), mealType: mealTypeForTime(now) },
    });
  };

  if (pending) {
    return <LoadingGrid />;
  }
  if (failed || !meals) {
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
        title="No saved meals yet"
        body="Save meals you eat often, or save a recipe as a meal. Then log them in one tap.">
        <Button label="New saved meal" icon="add" compact onPress={create} />
      </GentleError>
    );
  }
  const covers = new Map(recipes?.filter((r) => r.cover && r.status === 'ready').map((r) => [r.title, r.cover]));
  return (
    <>
      <SavedGrid>
        {meals.map((s, index) => {
          const items = s.items.map((i) => i.name).join(', ');
          const kcal = s.totals.itemsMissingKcal < s.items.length ? formatNumber(Math.round(s.totals.kcal)) : undefined;
          return (
            <SavedTile
              key={s.id}
              index={index}
              title={s.name}
              photo={covers.get(s.name)}
              ingredients={items}
              kcal={kcal}
              onPress={() => log(s)}
              onEdit={() => edit(s)}
              accessibilityLabel={`Log ${s.name}${kcal ? `, ${kcal} kcal` : ''}: ${items}`}
            />
          );
        })}
      </SavedGrid>
      <View style={{ padding: spacing.lg }}>
        <Button label="New saved meal" icon="add" onPress={create} />
      </View>
    </>
  );
}
