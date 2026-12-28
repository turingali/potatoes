import { addDays, format, isSameMonth, startOfDay, startOfToday, subDays } from 'date-fns';
import { useRouter } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import type { Meal, SupplementIntake } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { HistoryCluster } from '@/components/history-cluster';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { useTabBarSpace } from '@/components/tab-bar';
import { radius, spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { themedStyles, useColors } from '@/lib/theme';

const HISTORY_DAYS = 14;

export default function HistoryScreen() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const hideTabBar = useHideTabBarOnScroll();

  const today = startOfToday();
  const first = subDays(today, HISTORY_DAYS - 1);
  const range = { from: first.toISOString(), to: addDays(today, 1).toISOString() };
  const months = isSameMonth(first, today)
    ? format(today, 'MMMM')
    : `${format(first, 'MMM')} – ${format(today, 'MMM')}`;

  const query = useListMeals(range);
  const intakesQuery = useListSupplementIntakes(range);
  const days = groupByDay(first, query.data?.meals ?? [], intakesQuery.data?.intakes ?? []);

  const refresh = () => {
    void query.refetch();
    void intakesQuery.refetch();
  };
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
          onRefresh={refresh}
          tintColor={colors.textSecondary}
        />
      }>
      <View style={styles.header}>
        <AppText
          accessibilityRole="header"
          accessibilityLabel={`History, ${format(first, 'd MMMM')} to ${format(today, 'd MMMM')}`}
          style={styles.title}>
          {format(first, 'd')} to {format(today, 'd')}
        </AppText>
        <AppText style={styles.subtitle}>
          {months}. Bigger shape, bigger day.
        </AppText>
      </View>

      {query.isPending || intakesQuery.isPending ? (
        <View style={styles.list}>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={84} rounded={radius.lg} />
          ))}
        </View>
      ) : query.isError || intakesQuery.isError ? (
        <StateMessage
          title="Couldn't load your history"
          description={describeError(query.error ?? intakesQuery.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: refresh }}
        />
      ) : days.every(({ meals, intakes }) => !meals.length && !intakes.length) ? (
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
        <HistoryCluster days={days} onOpenDay={openDay} />
      )}
    </ScrollView>
  );
}

function groupByDay(first: Date, meals: Meal[], intakes: SupplementIntake[]) {
  const days = Array.from({ length: HISTORY_DAYS }, (_, index) => ({
    day: addDays(first, index),
    meals: [] as Meal[],
    intakes: [] as SupplementIntake[],
  }));
  const byDay = new Map(days.map((entry) => [entry.day.getTime(), entry]));
  const bucket = (iso: string) => byDay.get(startOfDay(new Date(iso)).getTime());
  for (const meal of meals) bucket(meal.eatenAt)?.meals.push(meal);
  for (const intake of intakes) bucket(intake.takenAt)?.intakes.push(intake);
  return days;
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    gap: spacing.md,
  },
  header: {
    paddingHorizontal: spacing.lg,
  },
  title: {
    fontFamily: 'RoundedBlack',
    fontSize: 54,
    lineHeight: 58,
    letterSpacing: -2,
  },
  subtitle: {
    fontFamily: 'RoundedBold',
    fontSize: 17,
  },
  list: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
}));
