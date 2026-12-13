import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, FadeOutUp } from 'react-native-reanimated';

import { describeError } from '@/api/client';
import { useCreateMeal, useDeleteMeal } from '@/api/generated/endpoints';
import type { Meal } from '@/api/generated/model';
import { DAILY_PROTEIN_GOAL } from '@/constants/goals';
import { colors, spacing } from '@/constants/theme';
import {
  timeLeftToday,
  tierFor,
  type Buff,
  type BossDay,
  type HotbarEntry,
  type weeklyBoss,
} from '@/lib/game';
import { track } from '@/lib/analytics';
import { defaultEatenAt, mealTypeForTime, toDayParam } from '@/lib/meals';
import { MEALS_LIST_KEY } from '@/lib/query-client';

import { AppText } from './app-text';
import { Button } from './button';
import { showAlert } from './dialog';
import { PixelFrame, PixelText, SegmentBar, Sprite } from './pixel';

// ---- Tier badge ----

/** Streak + tier, e.g. [ingot] IRON · 5-day streak · 2 to Silver. */
export function TierBadge({ streak }: { streak: number }) {
  const { tier, next } = tierFor(streak);
  const label = tier
    ? `${tier.name} tier, ${streak}-day streak${next ? `, ${next.min - streak} days to ${next.name}` : ''}`
    : 'No streak yet. Log a meal to start one.';
  return (
    <View style={styles.tier} accessible accessibilityLabel={label}>
      <Sprite name="ingot" scale={2} palette={tier?.palette} silhouette={tier ? undefined : colors.border} />
      <PixelText size={8} bold color={tier ? 'text' : 'textTertiary'}>
        {tier ? tier.name.toUpperCase() : 'NO TIER'}
      </PixelText>
      <AppText variant="caption" color="textSecondary" tabular>
        {tier
          ? `${streak}-day streak${next ? ` · ${next.min - streak} to ${next.name}` : ''}`
          : 'Log a meal to start a streak'}
      </AppText>
    </View>
  );
}

// ---- Buffs ----

/** Status effects for the day. Goal buffs show faded until earned. */
export function BuffBar({ buffs, isToday }: { buffs: Buff[]; isToday: boolean }) {
  const active = buffs.filter((b) => b.active).length;
  const timeLeft = timeLeftToday();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">
          Buffs
        </AppText>
        <AppText variant="label" color="textSecondary" tabular>
          {active > 0 && isToday ? `${active} active · ${timeLeft} left` : `${active} active`}
        </AppText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.buffs}
        style={styles.bleed}>
        {buffs.map((b) => (
          <View
            key={b.id}
            style={[styles.buff, !b.active && styles.buffInactive]}
            accessible
            accessibilityLabel={b.active ? `${b.name}, active` : `${b.name}, not active yet, ${b.progress}`}>
            <View style={[styles.buffIcon, !b.active && styles.buffIconInactive]}>
              <Sprite name={b.sprite} scale={3} silhouette={b.active ? undefined : colors.textTertiary} />
            </View>
            <View>
              <AppText variant="label" color={b.active ? 'text' : 'textSecondary'}>
                {b.name}
              </AppText>
              <AppText variant="caption" color="textSecondary" tabular>
                {b.active ? (isToday ? 'Active' : 'Earned') : b.progress}
              </AppText>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

// ---- Hotbar ----

const HOTBAR_SLOTS = 6;
const SLOT_SIZE = 76;

/** Second tap within this window counts as a double-tap. */
const DOUBLE_TAP_MS = 260;

type Toast =
  | { kind: 'logged'; name: string; mealId: string }
  | { kind: 'removed'; name: string; meal: Meal }
  | { kind: 'none-left'; name: string };

const keyOf = (name: string) => name.trim().toLowerCase();

/**
 * Your most-logged meals as slots, for the selected day:
 * tap logs one more, double-tap removes the latest one. Both can be undone.
 */
export function Hotbar({ entries, day, dayMeals }: { entries: HotbarEntry[]; day: Date; dayMeals: Meal[] }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const createMeal = useCreateMeal();
  const deleteMeal = useDeleteMeal();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: string; n: number; delta: 1 | -1 } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set while waiting to see if a second tap follows; cleared when the wait ends.
  const lastTap = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(
    () => () => {
      clearTimer(toastTimer);
      if (lastTap.current) clearTimeout(lastTap.current.timer);
    },
    [],
  );

  const refresh = () => queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });

  const showToast = (t: Toast) => {
    setToast(t);
    clearTimer(toastTimer);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  const popFor = (key: string, delta: 1 | -1) => setPop((p) => ({ key, delta, n: (p?.n ?? 0) + 1 }));

  /** How many of this meal are logged on the selected day. */
  const onDay = (key: string) => dayMeals.filter((m) => keyOf(m.name) === key);

  const add = async (entry: HotbarEntry) => {
    setPendingKey(entry.key);
    try {
      const mealType = mealTypeForTime(new Date());
      const created = await createMeal.mutateAsync({ data: relogInput(entry.latest, day, mealType) });
      popFor(entry.key, 1);
      track('meal_relogged', { meal_type: mealType });
      showToast({ kind: 'logged', name: entry.name, mealId: created.id });
      await refresh();
    } catch (e) {
      showAlert(`Couldn’t log ${entry.name}`, describeError(e));
    } finally {
      setPendingKey(null);
    }
  };

  const remove = async (entry: HotbarEntry) => {
    const latest = onDay(entry.key).sort(
      (a, b) => new Date(b.eatenAt).getTime() - new Date(a.eatenAt).getTime(),
    )[0];
    if (!latest) {
      showToast({ kind: 'none-left', name: entry.name });
      return;
    }
    setPendingKey(entry.key);
    try {
      await deleteMeal.mutateAsync({ id: latest.id });
      popFor(entry.key, -1);
      track('meal_deleted');
      showToast({ kind: 'removed', name: entry.name, meal: latest });
      await refresh();
    } catch (e) {
      showAlert(`Couldn’t remove ${entry.name}`, describeError(e));
    } finally {
      setPendingKey(null);
    }
  };

  /** Wait briefly after a tap: a second tap on the same slot means remove instead of add. */
  const onTap = (entry: HotbarEntry) => {
    const prev = lastTap.current;
    if (prev && prev.key === entry.key) {
      clearTimeout(prev.timer);
      lastTap.current = null;
      void remove(entry);
      return;
    }
    if (prev) clearTimeout(prev.timer); // A tap on another slot ends the wait for this one.
    lastTap.current = {
      key: entry.key,
      timer: setTimeout(() => {
        lastTap.current = null;
        void add(entry);
      }, DOUBLE_TAP_MS),
    };
  };

  const undo = async () => {
    if (!toast || toast.kind === 'none-left') return;
    clearTimer(toastTimer);
    try {
      if (toast.kind === 'logged') {
        await deleteMeal.mutateAsync({ id: toast.mealId });
      } else {
        const m = toast.meal;
        await createMeal.mutateAsync({
          data: {
            name: m.name,
            mealType: m.mealType,
            eatenAt: m.eatenAt,
            note: m.note,
            items: m.items.map(({ id: _id, ...item }) => item),
          },
        });
      }
      setToast(null);
      await refresh();
    } catch (e) {
      showAlert('Couldn’t undo', describeError(e));
    }
  };

  const empty = Math.max(HOTBAR_SLOTS - entries.length, 0);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">
          Hotbar
        </AppText>
        {entries.length === 0 ? (
          <AppText variant="caption" color="textSecondary">
            Your go-to meals land here
          </AppText>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.slots}
        style={styles.bleed}>
        {entries.map((entry, i) => {
          const count = onDay(entry.key).length;
          return (
            <Pressable
              key={entry.key}
              onPress={() => onTap(entry)}
              disabled={pendingKey !== null}
              accessibilityRole="button"
              accessibilityLabel={`${entry.name}, ${count} logged this day`}
              accessibilityHint="Tap to log one more. Double-tap quickly to remove one."
              accessibilityActions={[{ name: 'activate' }, { name: 'decrement', label: `Remove one ${entry.name}` }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'activate') void add(entry);
                if (e.nativeEvent.actionName === 'decrement') void remove(entry);
              }}
              accessibilityState={{ busy: pendingKey === entry.key }}>
              {({ pressed }) => (
                <PixelFrame
                  style={pressed && styles.slotPressed}
                  contentStyle={[styles.slot, pressed && styles.slotInnerPressed]}>
                  <PixelText size={8} color="textTertiary" style={styles.slotIndex}>
                    {i + 1}
                  </PixelText>
                  {count > 0 ? (
                    <View style={styles.dayCount}>
                      <PixelText size={8} bold color="onAccent">
                        {count}
                      </PixelText>
                    </View>
                  ) : null}
                  <AppText variant="caption" numberOfLines={2} style={styles.slotName}>
                    {entry.name}
                  </AppText>
                  {pendingKey === entry.key ? <View style={styles.slotBusy} /> : null}
                  {pop?.key === entry.key ? (
                    <Animated.View
                      key={pop.n}
                      entering={FadeIn.duration(120)}
                      exiting={FadeOutUp.duration(500)}
                      style={styles.pop}>
                      <PixelText size={16} bold color={pop.delta > 0 ? 'accent' : 'danger'}>
                        {pop.delta > 0 ? '+1' : '−1'}
                      </PixelText>
                    </Animated.View>
                  ) : null}
                </PixelFrame>
              )}
            </Pressable>
          );
        })}
        {Array.from({ length: empty }, (_, i) => (
          <Pressable
            key={`empty-${i}`}
            onPress={() => router.push({ pathname: '/log-meal', params: { date: toDayParam(day) } })}
            accessibilityRole="button"
            accessibilityLabel="Empty slot. Log a meal">
            <PixelFrame muted contentStyle={[styles.slot, styles.slotEmpty]}>
              <PixelText size={8} color="textTertiary" style={styles.slotIndex}>
                {entries.length + i + 1}
              </PixelText>
            </PixelFrame>
          </Pressable>
        ))}
      </ScrollView>

      {toast ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.toast}>
          <AppText variant="label" color="onAccent" numberOfLines={1} style={styles.flex}>
            {toast.kind === 'logged'
              ? `Logged ${toast.name}`
              : toast.kind === 'removed'
                ? `Removed ${toast.name}`
                : `No ${toast.name} logged this day`}
          </AppText>
          {toast.kind !== 'none-left' ? (
            <Pressable
              onPress={undo}
              accessibilityRole="button"
              accessibilityLabel={`Undo ${toast.kind === 'logged' ? 'logging' : 'removing'} ${toast.name}`}
              hitSlop={8}>
              <PixelText size={8} bold color="onAccent">
                UNDO
              </PixelText>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function relogInput(meal: Meal, day: Date, mealType: ReturnType<typeof mealTypeForTime>) {
  return {
    name: meal.name,
    mealType,
    eatenAt: defaultEatenAt(day, mealType).toISOString(),
    items: meal.items.map(({ id: _id, ...item }) => item),
  };
}

function clearTimer(timer: { current: ReturnType<typeof setTimeout> | null }) {
  if (timer.current) clearTimeout(timer.current);
  timer.current = null;
}

// ---- Weekly boss ----

type Boss = ReturnType<typeof weeklyBoss>;

/** This week's boss. Each day you hit your protein goal is one hit. */
export function BossCard({ boss }: { boss: Boss }) {
  const router = useRouter();
  return (
    <PixelFrame contentStyle={styles.boss}>
      <View
        style={styles.bossTop}
        accessible
        accessibilityLabel={
          boss.defeated
            ? `Weekly boss ${boss.name}, defeated.`
            : `Weekly boss ${boss.name}, ${boss.hp} of ${boss.maxHp} HP left. Hit ${DAILY_PROTEIN_GOAL} grams of protein on a day to deal one hit.`
        }>
        <View style={[styles.bossSprite, boss.defeated && styles.bossDefeated]}>
          <Sprite name="boss" scale={4} palette={boss.palette} />
        </View>
        <View style={styles.flex}>
          <PixelText size={8} color="textSecondary">
            WEEKLY BOSS
          </PixelText>
          <PixelText size={16} bold numberOfLines={1}>
            {boss.name}
          </PixelText>
          <View style={styles.hpRow}>
            <View style={styles.flex}>
              <SegmentBar value={boss.hp} max={boss.maxHp} segments={boss.maxHp} color={colors.danger} height={10} />
            </View>
            <PixelText size={8} bold color="textSecondary">
              HP {boss.hp}/{boss.maxHp}
            </PixelText>
          </View>
        </View>
      </View>

      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {boss.days.map((d) => (
          <DayPip key={d.date.toISOString()} day={d} />
        ))}
      </View>

      <AppText variant="caption" color="textSecondary">
        {boss.defeated
          ? 'Defeated! A new boss shows up on Monday.'
          : `Hit ${DAILY_PROTEIN_GOAL} g protein on a day to deal a hit. ${boss.hp} more to win.`}
      </AppText>

      {!boss.defeated && boss.days.some((d) => d.state === 'today') ? (
        <Button label="Log a meal" variant="secondary" compact icon="add" onPress={() => router.push('/log-meal')} />
      ) : null}
    </PixelFrame>
  );
}

function DayPip({ day }: { day: BossDay }) {
  const style = {
    hit: styles.pipHit,
    miss: styles.pipMiss,
    today: styles.pipToday,
    future: styles.pipFuture,
  }[day.state];
  return (
    <View style={styles.pipCol}>
      <View style={[styles.pip, style]}>
        {day.state === 'hit' ? (
          <PixelText size={8} bold color="onAccent">
            X
          </PixelText>
        ) : null}
      </View>
      <PixelText size={8} color={day.state === 'today' ? 'text' : 'textTertiary'}>
        {format(day.date, 'EEEEE')}
      </PixelText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  // Let horizontal rows scroll edge to edge while lining up with the page padding.
  bleed: {
    marginHorizontal: -spacing.lg,
  },
  tier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  buffs: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  buff: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 4,
  },
  buffInactive: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
  },
  buffIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 2,
  },
  buffIconInactive: {
    opacity: 0.5,
  },
  slots: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 2,
    gap: spacing.sm,
  },
  slot: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    padding: 6,
    justifyContent: 'center',
  },
  slotPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
  },
  slotInnerPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  slotEmpty: {
    backgroundColor: 'transparent',
  },
  slotIndex: {
    position: 'absolute',
    top: 3,
    left: 5,
  },
  slotName: {
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 15,
  },
  slotBusy: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.surface,
    opacity: 0.6,
  },
  pop: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
  },
  // How many are logged on the selected day — what tap/double-tap changes.
  dayCount: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.text,
    borderRadius: 4,
  },
  boss: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  bossTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bossSprite: {
    padding: spacing.sm,
    backgroundColor: colors.surfaceMuted,
  },
  bossDefeated: {
    opacity: 0.35,
  },
  hpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pipCol: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  pip: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  pipHit: {
    backgroundColor: colors.accent,
    borderColor: colors.text,
  },
  pipMiss: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  pipToday: {
    borderColor: colors.text,
    borderStyle: 'dashed',
  },
  pipFuture: {
    borderColor: colors.border,
  },
});
