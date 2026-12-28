import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, FadeOutUp } from 'react-native-reanimated';

import type { Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { HandFrame, HandText } from '@/components/hand-drawn';
import { MealIcon } from '@/components/meal-icon';
import { radius, spacing } from '@/constants/theme';
import type { HotbarEntry } from '@/lib/game';
import { toDayParam } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { useHotbar } from './use-hotbar';

const HOTBAR_SLOTS = 6;
const SLOT_SIZE = 88;

/**
 * Your most-logged meals as slots, for the selected day:
 * tap logs one more, double-tap removes the latest one. Both can be undone.
 */
export function Hotbar({ entries, day, dayMeals }: { entries: HotbarEntry[]; day: Date; dayMeals: Meal[] }) {
  const styles = useStyles();
  const router = useRouter();
  const { pendingKey, pop, toast, onDay, add, remove, onTap, undo } = useHotbar(day, dayMeals);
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
                <HandFrame
                  style={pressed && styles.slotPressed}
                  contentStyle={[styles.slot, pressed && styles.slotInnerPressed]}>
                  <HandText size={16} color="textTertiary" style={styles.slotIndex}>
                    {i + 1}
                  </HandText>
                  {count > 0 ? (
                    <View style={styles.dayCount}>
                      <AppText variant="caption" tabular color="onAccent" style={styles.dayCountText}>
                        {count}
                      </AppText>
                    </View>
                  ) : null}
                  <MealIcon meal={entry.latest} size={36} />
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
                      <HandText size={26} color={pop.delta > 0 ? 'accent' : 'textSecondary'}>
                        {pop.delta > 0 ? '+1' : '−1'}
                      </HandText>
                    </Animated.View>
                  ) : null}
                </HandFrame>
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
            <HandFrame muted contentStyle={[styles.slot, styles.slotEmpty]}>
              <HandText size={16} color="textTertiary" style={styles.slotIndex}>
                {entries.length + i + 1}
              </HandText>
            </HandFrame>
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
              <AppText variant="label" color="onAccent" style={styles.undo}>
                Undo
              </AppText>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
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
  slots: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 2,
    gap: spacing.sm,
  },
  slot: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    padding: 6,
    alignItems: 'center',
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
    top: 2,
    left: 8,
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
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentFill,
  },
  dayCountText: {
    fontSize: 11,
    lineHeight: 15,
  },
  undo: {
    textDecorationLine: 'underline',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.accentFill,
    borderRadius: radius.md,
  },
}));
