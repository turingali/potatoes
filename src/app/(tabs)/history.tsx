import { useQueryClient } from '@tanstack/react-query';
import { addDays, format, isToday, isYesterday, startOfDay, startOfToday, subDays } from 'date-fns';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import type { Meal, SupplementIntake } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { PhotoCalendar } from '@/components/photo-calendar';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { useTabBarSpace } from '@/components/tab-bar';
import { ListGroup } from '@/components/list-group';
import { iconSize, radius, spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';
import { dayTotals } from '@/lib/nutrition';
import { MEALS_LIST_KEY } from '@/lib/query-client';
import { themedStyles, useColors } from '@/lib/theme';

const HISTORY_DAYS = 14;

export default function HistoryScreen() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const hideTabBar = useHideTabBarOnScroll();

  const range = useMemo(() => {
    const today = startOfToday();
    return {
      from: subDays(today, HISTORY_DAYS - 1).toISOString(),
      to: addDays(today, 1).toISOString(),
    };
  }, []);

  const query = useListMeals(range);
  const intakesQuery = useListSupplementIntakes(range);
  const days = useMemo(
    () => groupByDay(query.data?.meals ?? [], intakesQuery.data?.intakes ?? []),
    [query.data, intakesQuery.data],
  );

  const openDay = (day: Date) =>
    router.navigate({ pathname: '/', params: { date: toDayParam(day) } });

  return (
    <ScrollView
      {...hideTabBar}
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.lg, paddingBottom: tabBarSpace },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching || intakesQuery.isRefetching}
          onRefresh={() => {
            void queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
            void intakesQuery.refetch();
          }}
          tintColor={colors.textSecondary}
        />
      }>
      <AppText variant="title" accessibilityRole="header">
        History
      </AppText>

      <PhotoCalendar onOpenDay={openDay} />

      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          Last {HISTORY_DAYS} days
        </AppText>

        {query.isPending ? (
          <Skeleton height={320} rounded={radius.lg} />
        ) : query.isError ? (
          <StateMessage
            title="Couldn't load your history"
            description={describeError(query.error)}
            action={{ label: 'Try again', icon: 'refresh', onPress: () => query.refetch() }}
          />
        ) : days.length === 0 ? (
          <StateMessage
            title="Nothing logged in the last two weeks"
            description="Meals you log show up here, grouped by day."
            action={{
              label: 'Log a meal',
              icon: 'add',
              onPress: () =>
                router.push({
                  pathname: '/log-meal',
                  params: { date: toDayParam(new Date()), mealType: mealTypeForTime(new Date()) },
                }),
            }}
          />
        ) : (
          <ListGroup>
            {days.map(({ day, meals, intakes }) => (
              <DayRow
                key={day.toISOString()}
                day={day}
                meals={meals}
                intakes={intakes}
                onPress={() => openDay(day)}
              />
            ))}
          </ListGroup>
        )}
      </View>
    </ScrollView>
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
  const title = isToday(day) ? 'Today' : isYesterday(day) ? 'Yesterday' : format(day, 'EEE, d MMM');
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

/** Newest day first; only days with meals or supplements. */
function groupByDay(meals: Meal[], intakes: SupplementIntake[]) {
  const byDay = new Map<number, { meals: Meal[]; intakes: SupplementIntake[] }>();
  const bucket = (iso: string) => {
    const key = startOfDay(new Date(iso)).getTime();
    let b = byDay.get(key);
    if (!b) {
      b = { meals: [], intakes: [] };
      byDay.set(key, b);
    }
    return b;
  };
  for (const m of meals) bucket(m.eatenAt).meals.push(m);
  for (const i of intakes) bucket(i.takenAt).intakes.push(i);
  return [...byDay.entries()]
    .sort(([a], [b]) => b - a)
    .map(([key, b]) => ({ day: new Date(key), ...b }));
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xl,
  },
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
