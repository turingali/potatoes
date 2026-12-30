import { useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday, startOfMonth } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { describeError } from '@/api/client';
import { useListMeals, useListSupplementIntakes } from '@/api/generated/endpoints';
import type { Meal } from '@/api/generated/model';
import { DateCard, MealPicture } from '@/components/date-card';
import { GentleError } from '@/components/gentle-error';
import { HandButton } from '@/components/hand-button';
import { Icon } from '@/components/icon';
import { LiftSheet } from '@/components/lift-sheet';
import { PhotoCalendar } from '@/components/photo-calendar';
import { SegmentedControl, type Segment } from '@/components/segmented-control';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { iconSize, radius } from '@/constants/theme';
import { monthRange } from '@/lib/calendar';
import { canFindFood } from '@/lib/food-wall';
import { groupByDay, mainMeal, type HistoryDay } from '@/lib/history';
import { formatNumber, formatTime, pickedDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { dayTotals, mealHasKcal } from '@/lib/nutrition';
import { MEALS_LIST_KEY, SUPPLEMENT_INTAKES_KEY } from '@/lib/query-client';
import { formatDose } from '@/lib/supplements';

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

type Card = {
  id: string;
  day: Date;
  /** Pictured on the card; without one it's a supplement. */
  meal?: Meal;
  /** Set when the card is one meal, which it opens. */
  mealId?: string;
  title: string;
  amount?: string;
  detail: string;
};

const count = (n: number, thing: string) => (n ? `${n} ${thing}${n === 1 ? '' : 's'}` : null);

/** What one day puts in each tab. */
const CARDS: Record<HistoryTab, (day: HistoryDay) => Card[]> = {
  days: ({ day, meals, intakes }) => {
    const { kcal, hasKcal } = dayTotals(meals, intakes);
    const main = mainMeal(meals);
    // The pictured meal is named first.
    const names = main ? [main, ...meals.filter((m) => m !== main)].map((m) => m.name) : intakes.map((i) => i.displayName);
    return [
      {
        id: String(day.getTime()),
        day,
        meal: main,
        title: names.join(', '),
        amount: hasKcal ? `${formatNumber(kcal)} kcal` : undefined,
        detail: count(meals.length, 'meal') ?? count(intakes.length, 'supplement') ?? '',
      },
    ];
  },
  meals: ({ day, meals }) =>
    meals.map((meal) => ({
      id: meal.id,
      day,
      meal,
      mealId: meal.id,
      title: meal.name,
      amount: mealHasKcal(meal) ? `${formatNumber(meal.totals.kcal)} kcal` : undefined,
      detail: formatTime(meal.eatenAt),
    })),
  supplements: ({ day, intakes }) =>
    intakes.map((i) => ({
      id: i.id,
      day,
      title: i.displayName,
      amount: formatDose(i.doseAmount, i.doseUnit),
      detail: formatTime(i.takenAt),
    })),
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

  const openDay = (day: Date) => router.navigate({ pathname: '/', params: { date: pickedDayParam(day) } });

  const needed = tab === 'days' ? [mealsQuery, intakesQuery] : [tab === 'meals' ? mealsQuery : intakesQuery];
  const failed = needed.find((q) => q.isError);
  const pending = needed.some((q) => q.isPending);
  const cards = failed || pending ? [] : days.flatMap(CARDS[tab]);

  return (
    <LiftSheet<Card>
      title="History"
      action={
        canFindFood ? (
          <HandButton
            label="Food wall"
            hint="See all the food in your gallery"
            color="onBackdrop"
            onPress={() => router.push('/food-wall')}
          />
        ) : null
      }
      path="/history"
      handle={{ lift: 'Show the whole list', lower: 'Show the calendar' }}
      behind={<PhotoCalendar month={month} onMonth={setMonth} onOpenDay={openDay} />}
      header={<SegmentedControl segments={TABS} selected={tab} onSelect={setTab} />}
      listKey={`${tab} ${month.getTime()}`}
      data={cards}
      keyExtractor={(c) => c.id}
      renderItem={({ item: { meal, mealId, day, title, amount, detail } }) => (
        <DateCard
          picture={meal ? <MealPicture meal={meal} /> : <Icon name="supplement" size={iconSize.lg} color="textSecondary" />}
          title={title}
          amount={amount}
          detail={detail}
          day={day}
          onPress={() =>
            mealId ? router.push({ pathname: '/log-meal', params: { id: mealId } }) : openDay(day)
          }
          accessibilityLabel={[dayTitle(day), title, amount, detail].filter(Boolean).join(', ')}
          accessibilityHint={mealId ? 'Opens the meal to edit' : 'Opens this day'}
        />
      )}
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
