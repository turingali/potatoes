import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, FadeOutUp } from 'react-native-reanimated';

import type { Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { PixelFrame, PixelText } from '@/components/pixel';
import { spacing } from '@/constants/theme';
import type { HotbarEntry } from '@/lib/game';
import { toDayParam } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { useHotbar } from './use-hotbar';

const HOTBAR_SLOTS = 6;
const SLOT_SIZE = 76;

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
}));
