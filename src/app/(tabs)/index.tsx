import { keepPreviousData } from '@tanstack/react-query';
import { addDays, format, isToday, isYesterday, startOfToday } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes, useListSupplements } from '@/api/generated/endpoints';
import type { Goals, Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { CalorieCard } from '@/components/calorie-card';
import { DayStrip } from '@/components/day-strip';
import { BossCard } from '@/components/game/boss-card';
import { BuffBar } from '@/components/game/buff-bar';
import { Hotbar } from '@/components/game/hotbar';
import { TierBadge } from '@/components/game/tier-badge';
import { MealSection } from '@/components/meal-section';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { useTabBarSpace } from '@/components/tab-bar';
import { SupplementsCard } from '@/components/supplements-card';
import { WhatsNewTitle } from '@/components/whats-new-title';
import { faded, radius, spacing } from '@/constants/theme';
import { buffsFor, currentStreak, hotbarEntries, totalsByDay, weeklyBoss } from '@/lib/game';
import { useGoals } from '@/lib/goals';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { dayTotals } from '@/lib/nutrition';
import { dayRange, fromDayParam, MEAL_TYPE_LABELS, MEAL_TYPES, mealTypeForTime, pickedDayParam, toDayParam, type MealType } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { useSession } from '@/lib/session';
import { themedStyles, useColors } from '@/lib/theme';
import { useToday } from '@/lib/use-today';
import { useHasNews } from '@/lib/whats-new';

export default function TodayScreen() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const hideTabBar = useHideTabBarOnScroll();
  const { state: session } = useSession();
  const hasNews = useHasNews();
  const params = useLocalSearchParams<{ date?: string }>();
  const day = fromDayParam(params.date) ?? startOfToday();
  const dayParam = toDayParam(day);

  const query = useListMeals(dayRange(day));
  const meals = query.data?.meals ?? [];
  const intakesQuery = useListSupplementIntakes(dayRange(day));
  const intakes = intakesQuery.data?.intakes ?? [];

  // The game layer looks at the last 30 days, always counted from the real today.
  const goals = useGoals();
  const game = useGameData(goals);
  const stack = useListSupplements().data?.supplements ?? [];
  const buffs = buffsFor(dayTotals(meals, intakes), intakes, goals, stack);

  const selectDay = (d: Date) => router.setParams({ date: pickedDayParam(d) });

  const openLog = (mealType?: MealType) =>
    router.push({
      pathname: '/log-meal',
      params: { date: dayParam, mealType: mealType ?? mealTypeForTime(new Date()) },
    });

  const openMeal = (meal: Meal) =>
    router.push({ pathname: '/log-meal', params: { id: meal.id } });

  return (
    <View style={styles.screen}>
      <ScrollView
        {...hideTabBar}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.lg, paddingBottom: tabBarSpace },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching || intakesQuery.isRefetching}
            onRefresh={() => {
              void query.refetch();
              void intakesQuery.refetch();
            }}
            tintColor={colors.textSecondary}
          />
        }>
        <View style={styles.header}>
          <View style={styles.headerText}>
            {hasNews && isToday(day) ? (
              <WhatsNewTitle onPress={() => router.push('/whats-new')} />
            ) : (
              <AppText variant="title" accessibilityRole="header">
                {dayTitle(day)}
              </AppText>
            )}
            <AppText variant="body" color="textSecondary">
              {format(day, 'EEEE, d MMMM')}
            </AppText>
            {game ? <TierBadge streak={game.streak} /> : null}
          </View>
          {!isToday(day) ? (
            <Button
              label="Today"
              variant="secondary"
              compact
              onPress={() => selectDay(startOfToday())}
            />
          ) : null}
          {session.status === 'signedIn' ? (
            <Pressable
              onPress={() => router.push('/account')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Account"
              style={({ pressed }) => pressed && styles.pressed}>
              <Avatar user={session.user} />
            </Pressable>
          ) : null}
        </View>

        <DayStrip selected={day} onSelect={selectDay} />

        {query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <StateMessage
            title="Couldn't load your meals"
            description={describeError(query.error)}
            action={{ label: 'Try again', icon: 'refresh', onPress: () => query.refetch() }}
          />
        ) : (
          <>
            <CalorieCard meals={meals} intakes={intakes} isToday={isToday(day)} />
            {game ? <Hotbar entries={game.hotbar} day={day} dayMeals={meals} /> : null}
            {meals.length === 0 ? (
              <StateMessage
                title={isToday(day) ? 'Nothing logged yet' : 'Nothing logged this day'}
                description="Add what you ate. The amount and calories are optional."
                action={{ label: 'Log a meal', icon: 'add', onPress: () => openLog() }}
              />
            ) : (
              MEAL_TYPES.map((type) => {
                const ofType = meals.filter((m) => m.mealType === type);
                return ofType.length > 0 ? (
                  <MealSection key={type} title={MEAL_TYPE_LABELS[type]} meals={ofType} onPressMeal={openMeal} />
                ) : null;
              })
            )}
            <BuffBar buffs={buffs} isToday={isToday(day)} />
            <SupplementsCard day={day} intakes={intakes} />
            {game ? <BossCard boss={game.boss} /> : null}
          </>
        )}
      </ScrollView>

    </View>
  );
}

/** Last 30 days of meals and intakes → streak, hotbar and this week's boss. */
function useGameData(goals: Goals) {
  const today = useToday();
  const range = { from: addDays(today, -30).toISOString(), to: addDays(today, 1).toISOString() };
  // On a new day, yesterday's list stays up until the new one arrives.
  const meals = useListMeals(range, { query: { placeholderData: keepPreviousData } });
  const intakes = useListSupplementIntakes(range, { query: { placeholderData: keepPreviousData } });
  if (!meals.data) return null;

  const byDay = totalsByDay(meals.data.meals, intakes.data?.intakes ?? []);
  return {
    streak: currentStreak(byDay, today),
    hotbar: hotbarEntries(meals.data.meals),
    boss: weeklyBoss(byDay, goals, today),
  };
}

function dayTitle(day: Date) {
  if (isToday(day)) return 'Today';
  if (isYesterday(day)) return 'Yesterday';
  return format(day, 'd MMM');
}

function LoadingState() {
  const styles = useStyles();
  return (
    <View style={styles.loading}>
      <Skeleton height={330} rounded={radius.lg} />
      <Skeleton width={120} height={22} />
      <Skeleton height={80} rounded={radius.lg} />
      <Skeleton width={100} height={22} />
      <Skeleton height={80} rounded={radius.lg} />
    </View>
  );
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  pressed: {
    opacity: faded.pressed,
  },
  loading: {
    gap: spacing.lg,
  },
}));
