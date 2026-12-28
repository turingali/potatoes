import { useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday, startOfMonth } from 'date-fns';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import type { Meal, SupplementIntake } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { GentleError } from '@/components/gentle-error';
import { Icon } from '@/components/icon';
import { LiftSheet } from '@/components/lift-sheet';
import { ListGroup, ListRow } from '@/components/list-group';
import { MealSection } from '@/components/meal-section';
import { PhotoCalendar } from '@/components/photo-calendar';
import { SegmentedControl, type Segment } from '@/components/segmented-control';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { iconSize, radius, spacing } from '@/constants/theme';
import { monthRange } from '@/lib/calendar';
import { groupByDay, type HistoryDay } from '@/lib/history';
import { formatNumber, formatTime, toDayParam } from '@/lib/meals';
import { dayTotals } from '@/lib/nutrition';
import { MEALS_LIST_KEY, SUPPLEMENT_INTAKES_KEY } from '@/lib/query-client';
import { formatDose } from '@/lib/supplements';
import { themedStyles } from '@/lib/theme';

type HistoryTab = 'days' | 'meals' | 'supplements';

const TABS: Segment<HistoryTab>[] = [
  { key: 'days', label: 'Days' },
  { key: 'meals', label: 'Meals' },
  { key: 'supplements', label: 'Supplements' },
];

const EMPTY: Record<HistoryTab, string> = {
  days: 'Nothing logged',
  meals: 'No meals',
  supplements: 'No supplements',
};

const dayTitle = (day: Date) => (isToday(day) ? 'Today' : isYesterday(day) ? 'Yesterday' : format(day, 'EEE, d MMM'));

/** A month of food photos, with a sheet under it that lists the same month. */
export default function HistoryScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [tab, setTab] = useState<HistoryTab>('days');

  const range = monthRange(month);
  const mealsQuery = useListMeals(range);
  const intakesQuery = useListSupplementIntakes(range);
  const days = useMemo(
    () => groupByDay(mealsQuery.data?.meals ?? [], intakesQuery.data?.intakes ?? []),
    [mealsQuery.data, intakesQuery.data],
  );

  // Meals logged on another phone show up when you come back here.
  useFocusEffect(
    useCallback(() => {
      for (const queryKey of [MEALS_LIST_KEY, SUPPLEMENT_INTAKES_KEY]) {
        void queryClient.refetchQueries({ queryKey, type: 'active', stale: true });
      }
    }, [queryClient]),
  );

  const openDay = (day: Date) => router.navigate({ pathname: '/', params: { date: toDayParam(day) } });

  const needed = tab === 'days' ? [mealsQuery, intakesQuery] : [tab === 'meals' ? mealsQuery : intakesQuery];
  const failed = needed.find((q) => q.isError);
  const pending = needed.some((q) => q.isPending);
  const shown = failed || pending ? [] : days.filter((d) => tab === 'days' || d[tab === 'meals' ? 'meals' : 'intakes'].length > 0);

  return (
    <LiftSheet<HistoryDay[]>
      title="History"
      path="/history"
      handle={{ lift: 'Show the whole list', lower: 'Show the calendar' }}
      behind={<PhotoCalendar month={month} onMonth={setMonth} onOpenDay={openDay} />}
      header={<SegmentedControl segments={TABS} selected={tab} onSelect={setTab} />}
      listKey={`${tab} ${month.getTime()}`}
      // Days are rows of one card; the other tabs give each day its own.
      data={shown.length === 0 ? [] : tab === 'days' ? [shown] : shown.map((d) => [d])}
      keyExtractor={(group) => String(group[0].day.getTime())}
      renderItem={({ item: group }) =>
        tab === 'days' ? (
          <ListGroup>
            {group.map((d) => (
              <DayRow key={d.day.getTime()} {...d} onPress={() => openDay(d.day)} />
            ))}
          </ListGroup>
        ) : tab === 'meals' ? (
          <MealSection
            title={dayTitle(group[0].day)}
            meals={group[0].meals}
            onPressMeal={(meal) => router.push({ pathname: '/log-meal', params: { id: meal.id } })}
          />
        ) : (
          <IntakeSection {...group[0]} onPress={() => openDay(group[0].day)} />
        )
      }
      empty={
        failed ? (
          <StateMessage
            title="Couldn’t load your history"
            description={describeError(failed.error)}
            action={{ label: 'Try again', icon: 'refresh', onPress: () => needed.forEach((q) => void q.refetch()) }}
          />
        ) : pending ? (
          <Skeleton height={320} rounded={radius.lg} />
        ) : (
          <GentleError
            plain
            sketch="potato"
            title={`${EMPTY[tab]} in ${format(month, 'MMMM')}`}
            body="What you log this month shows up here, day by day."
          />
        )
      }
    />
  );
}

/** The supplements taken on one day. */
function IntakeSection({ day, intakes, onPress }: HistoryDay & { onPress: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {dayTitle(day)}
      </AppText>
      <ListGroup>
        {intakes.map((i) => {
          const detail = `${formatDose(i.doseAmount, i.doseUnit)} · ${formatTime(i.takenAt)}`;
          return (
            <ListRow
              key={i.id}
              title={i.displayName}
              subtitle={detail}
              onPress={onPress}
              accessibilityLabel={`${i.displayName}, ${detail}`}
              accessibilityHint="Opens this day"
            />
          );
        })}
      </ListGroup>
    </View>
  );
}

function DayRow({
  day,
  meals,
  intakes,
  onPress,
}: {
  day: Date;
  meals: Meal[];
  intakes: SupplementIntake[];
  onPress: () => void;
}) {
  const styles = useStyles();
  const { kcal, hasKcal } = dayTotals(meals, intakes);
  const title = dayTitle(day);
  const counts = [
    meals.length ? `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}` : null,
    intakes.length ? `${intakes.length} ${intakes.length === 1 ? 'supplement' : 'supplements'}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const kcalText = hasKcal ? `${formatNumber(kcal)} kcal` : null;
  const names = meals.map((m) => m.name).join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${counts}${kcalText ? `, ${kcalText}` : ''}${names ? `: ${names}` : ''}`}
      style={({ pressed }) => [styles.day, pressed && styles.dayPressed]}>
      <View style={styles.dayText}>
        <View style={styles.dayTitleRow}>
          <AppText variant="row" numberOfLines={1} style={styles.dayTitle}>
            {title}
          </AppText>
          {kcalText ? (
            <AppText variant="label" style={styles.dayKcal}>
              {kcalText}
            </AppText>
          ) : null}
        </View>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {counts}
          {names ? ` · ${names}` : ''}
        </AppText>
      </View>
      <Icon name="chevronRight" size={iconSize.sm} color="textTertiary" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  dayPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  dayText: {
    flex: 1,
    gap: spacing.xs,
  },
  dayKcal: {
    flexShrink: 0,
  },
  dayTitle: {
    flexShrink: 1,
  },
  dayTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
}));
