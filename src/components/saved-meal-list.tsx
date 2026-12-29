import { View } from 'react-native';

import type { SavedMeal } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';

import { Button } from './button';
import { GentleError } from './gentle-error';
import { AddRow, ListGroup, ListRow } from './list-group';
import { MealIcon } from './meal-icon';
import { Skeleton } from './skeleton';

const THUMB = 44;

type Props = {
  meals?: SavedMeal[];
  pending: boolean;
  failed: boolean;
  retry: () => void;
};

/** Your saved meals, with loading, error and empty states. */
export function SavedMealList({ meals, pending, failed, retry }: Props) {
  const styles = useStyles();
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
  return (
    <ListGroup inset={spacing.lg + THUMB + spacing.md}>
      {meals.map((s) => (
        <SavedMealRow key={s.id} saved={s} onLog={() => log(s)} onEdit={() => edit(s)} />
      ))}
      <AddRow label="New saved meal" onPress={create} />
    </ListGroup>
  );
}

/** A saved meal: tap to log it now; the pencil edits it. */
function SavedMealRow({ saved, onLog, onEdit }: { saved: SavedMeal; onLog: () => void; onEdit: () => void }) {
  const styles = useStyles();
  const items = saved.items.map((i) => i.name).join(', ');
  const hasKcal = saved.totals.itemsMissingKcal < saved.items.length;
  const kcal = hasKcal ? `${formatNumber(Math.round(saved.totals.kcal))} kcal` : undefined;
  return (
    <ListRow
      leading={
        <View style={styles.thumb}>
          <MealIcon meal={saved} size={36} />
        </View>
      }
      title={saved.name}
      subtitle={items}
      value={kcal}
      onPress={onLog}
      accessibilityLabel={`Log ${saved.name}${kcal ? `, ${kcal}` : ''}: ${items}`}
      accessibilityHint="Opens it ready to log"
      action={{ icon: 'edit', label: `Edit ${saved.name}`, onPress: onEdit }}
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
  skeletonRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
}));
