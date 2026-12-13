import { format, parseISO } from 'date-fns';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useGetStats } from '@/api/generated/endpoints';
import type { StatsDay, StatsTotals } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Skeleton } from '@/components/skeleton';
import { colors, radius, spacing } from '@/constants/theme';

/** App-wide numbers for the app's admins: users, activity and what people log. */
export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const stats = useGetStats();

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
      refreshControl={
        <RefreshControl refreshing={stats.isRefetching} onRefresh={() => void stats.refetch()} tintColor={colors.accent} />
      }>
      {stats.isPending ? (
        <View style={styles.grid}>
          {Array.from({ length: 6 }, (_, i) => (
            <View key={i} style={styles.tile}>
              <Skeleton width={64} height={28} />
              <Skeleton width={96} height={14} />
            </View>
          ))}
        </View>
      ) : stats.isError ? (
        <AppText variant="body" color="danger">
          {describeError(stats.error)}
        </AppText>
      ) : (
        <StatsBody totals={stats.data.totals} days={stats.data.days} />
      )}
    </ScrollView>
  );
}

function StatsBody({ totals: t, days }: { totals: StatsTotals; days: StatsDay[] }) {
  const returnRate = t.returnableUsers > 0 ? Math.round((t.returnedUsers / t.returnableUsers) * 100) : null;
  return (
    <>
      <Section title="People">
        <View style={styles.grid}>
          <Tile value={t.users} label="Users" detail={`+${t.newUsers7d} this week`} />
          <Tile value={t.active1d} label="Active today" />
          <Tile value={t.active7d} label="Active this week" />
          <Tile value={t.active30d} label="Active this month" />
          <Tile
            value={returnRate === null ? '–' : `${returnRate}%`}
            label="Came back"
            detail={`${t.returnedUsers} of ${t.returnableUsers} used it on a later day`}
          />
          <Tile value={t.newUsers30d} label="New this month" />
        </View>
      </Section>

      <Section title="Logging">
        <View style={styles.grid}>
          <Tile value={t.meals} label="Meals logged" detail={`${t.meals7d} this week`} />
          <Tile value={t.usersWithMeals} label="Users who logged" />
          <Tile value={t.photos} label="Photos" />
          <Tile value={t.pinnedMeals} label="Pinned to Tavern" detail={`by ${t.pinningCooks} ${t.pinningCooks === 1 ? 'cook' : 'cooks'}`} />
        </View>
      </Section>

      <Section title="Last 30 days">
        <DailyBars title="Active users per day" days={days} pick={(d) => d.activeUsers} />
        <DailyBars title="New sign-ups per day" days={days} pick={(d) => d.newUsers} />
        <DailyBars title="Meals logged per day" days={days} pick={(d) => d.meals} />
        <AppText variant="caption" color="textTertiary">
          Days are in UTC. Tap a bar to see that day.
        </AppText>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Tile({ value, label, detail }: { value: number | string; label: string; detail?: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}${detail ? `, ${detail}` : ''}`}>
      <AppText variant="title" tabular>
        {value}
      </AppText>
      <AppText variant="label">{label}</AppText>
      {detail ? (
        <AppText variant="caption" color="textSecondary">
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

const CHART_HEIGHT = 96;

/** One series of daily bars. Tapping a bar shows that day's number above the chart. */
function DailyBars({ title, days, pick }: { title: string; days: StatsDay[]; pick: (d: StatsDay) => number }) {
  const [selected, setSelected] = useState<number | null>(null);
  const values = days.map(pick);
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const shown = selected ?? days.length - 1;

  return (
    <View style={styles.chart}>
      <View style={styles.chartHead}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="caption" color="textSecondary" tabular>
          {format(parseISO(days[shown].day), 'EEE d MMM')}: {values[shown]}
        </AppText>
      </View>
      <View
        style={styles.bars}
        accessible
        accessibilityLabel={`${title}: ${total} in the last 30 days, ${values[values.length - 1]} today, most in one day ${max}`}>
        {values.map((v, i) => (
          <Pressable
            key={days[i].day}
            style={styles.barSlot}
            onPress={() => setSelected(i === selected ? null : i)}
            hitSlop={{ top: 8, bottom: 8 }}>
            <View
              style={[
                styles.bar,
                {
                  height: v === 0 ? 2 : Math.max(4, (v / max) * CHART_HEIGHT),
                  backgroundColor: v === 0 ? colors.border : colors.accent,
                  opacity: selected === null || selected === i ? 1 : 0.35,
                },
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={styles.axis}>
        <AppText variant="caption" color="textTertiary">
          {format(parseISO(days[0].day), 'd MMM')}
        </AppText>
        <AppText variant="caption" color="textTertiary" tabular>
          max {max}
        </AppText>
        <AppText variant="caption" color="textTertiary">
          Today
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 2,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chart: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chartHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  bars: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  barSlot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
