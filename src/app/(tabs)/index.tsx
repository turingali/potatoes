import { keepPreviousData } from '@tanstack/react-query';
import { addDays, format, isToday, isYesterday, startOfToday } from 'date-fns';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes, useListSupplements } from '@/api/generated/endpoints';
import type { Goals, Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { BananaMeter } from '@/components/banana-meter';
import { HandText } from '@/components/hand-drawn';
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
import { faded, orchardSkies, radius, spacing } from '@/constants/theme';
import { buffsFor, currentStreak, hotbarEntries, totalsByDay, weeklyBoss } from '@/lib/game';
import { useGoals } from '@/lib/goals';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { dayTotals } from '@/lib/nutrition';
import { dayRange, fromDayParam, formatNumber, mealTypeForTime, pickedDayParam, toDayParam, type MealType } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { orchardPhase } from '@/lib/orchard-sky';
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
  const focused = useIsFocused();
  const sky = useOrchardSky(focused);
  const totals = dayTotals(meals, intakes);
  const left = goals.kcal - totals.kcal;
  const buffs = buffsFor(totals, intakes, goals, stack);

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
      {focused ? <StatusBar style="light" /> : null}
      <View style={{ height: insets.top, backgroundColor: sky.top }} />
      <ScrollView
        {...hideTabBar}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: tabBarSpace },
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
        <View
          style={[
            styles.sky,
            {
              backgroundColor: sky.top,
              backgroundImage: `linear-gradient(to bottom, ${sky.top} 25%, ${sky.glow} 65%, ${query.isSuccess ? sky.horizon : sky.glow} 85%)`,
            },
          ]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              {hasNews && isToday(day) ? (
                <WhatsNewTitle onPress={() => router.push('/whats-new')} />
              ) : (
                <AppText variant="title" color="onBackdrop" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
                  {dayTitle(day)}
                </AppText>
              )}
              {isToday(day) ? (
                <AppText variant="caption" color="onBackdrop">{format(day, 'EEE, d MMM')}</AppText>
              ) : (
                <Button label="Today" variant="secondary" compact onPress={() => selectDay(startOfToday())} />
              )}
            </View>
            {game ? <TierBadge streak={game.streak} /> : null}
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
          <View style={styles.week}>
            <DayStrip selected={day} onSelect={selectDay} />
          </View>
          {query.isSuccess ? (
            <>
              <View style={styles.summary} accessible>
                <HandText size={64} color="onBackdrop" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
                  {formatNumber(Math.abs(left))}
                </HandText>
                <AppText color="onBackdrop">
                  kcal {left < 0 ? 'over goal' : isToday(day) ? 'left' : 'under goal'}
                </AppText>
              </View>
              <BananaMeter progress={totals.kcal / goals.kcal} meals={meals} />
            </>
          ) : null}
        </View>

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
            <CalorieCard totals={totals} isToday={isToday(day)} />
            {game ? <Hotbar entries={game.hotbar} day={day} dayMeals={meals} /> : null}
            {meals.length === 0 ? (
              <StateMessage
                title={isToday(day) ? 'No meals logged yet' : 'No meals logged this day'}
                description="Add what you ate. The amount and calories are optional."
                action={{ label: 'Log a meal', icon: 'add', onPress: () => openLog() }}
              />
            ) : (
              <MealSection title={isToday(day) ? 'Today’s meals' : `Meals · ${format(day, 'd MMM')}`} meals={meals} onPressMeal={openMeal} />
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

function useOrchardSky(focused: boolean) {
  const [phase, setPhase] = useState(() => orchardPhase(new Date()));
  useEffect(() => {
    if (!focused) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      const now = new Date();
      setPhase(orchardPhase(now));
      timer = setTimeout(refresh, 60_000 - now.getTime() % 60_000);
    };
    refresh();
    const subscription = AppState.addEventListener('change', (status) => {
      clearTimeout(timer);
      if (status === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [focused]);
  return orchardSkies[phase];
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
  sky: {
    marginHorizontal: -spacing.lg,
    marginBottom: -spacing.sm,
  },
  week: { paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  summary: { alignItems: 'center', paddingHorizontal: spacing.lg },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    flex: 1,
  },
  pressed: {
    opacity: faded.pressed,
  },
  loading: {
    gap: spacing.lg,
  },
}));
