import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { HandText } from '@/components/hand-drawn';
import { MealIcon } from '@/components/meal-icon';
import { border, card, spacing } from '@/constants/theme';
import type { HotbarEntry } from '@/lib/game';
import { isBusy, logAgain, mealKey, removeLast, useJustLogged } from '@/lib/log-again';
import { toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';

const HOTBAR_SLOTS = 6;
const SLOT_SIZE = 88;

/** A second tap within this long makes it a double tap. */
const DOUBLE_TAP_MS = 260;

/** Your most-logged meals as slots, for the selected day: a tap logs one more, a double tap removes the latest. */
export function Hotbar({ entries, day, dayMeals }: { entries: HotbarEntry[]; day: Date; dayMeals: Meal[] }) {
  const styles = useStyles();
  const router = useRouter();
  const justLogged = useJustLogged();
  /** A tap waits this briefly, in case a second one follows. */
  const waiting = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const isLogged = (entry: HotbarEntry) => dayMeals.some((m) => mealKey(m.name) === entry.key);

  const add = ({ latest, photo }: HotbarEntry) =>
    logAgain({ name: latest.name, items: latest.items, photo: photo && { kind: 'saved', photo } }, day);
  const remove = (entry: HotbarEntry) => removeLast(entry.name, day, dayMeals);

  const tap = (entry: HotbarEntry) => {
    const first = waiting.current;
    if (first?.key === entry.key) {
      clearTimeout(first.timer);
      waiting.current = null;
      remove(entry);
      return;
    }
    // A tap on another slot leaves this one's to go through.
    const timer = setTimeout(() => {
      if (waiting.current?.timer === timer) waiting.current = null;
      add(entry);
    }, DOUBLE_TAP_MS);
    waiting.current = { key: entry.key, timer };
  };
  const empty = Math.max(HOTBAR_SLOTS - entries.length, 0);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">
          Quick add
        </AppText>
        {entries.length === 0 ? (
          <AppText variant="caption" color="textSecondary">
            Your go-to meals land here
          </AppText>
        ) : entries.some(isLogged) ? (
          <AppText variant="caption" color="textSecondary">
            Double tap to remove
          </AppText>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.slots}
        style={styles.bleed}>
        {entries.map((entry, i) => {
          const count = dayMeals.filter((m) => mealKey(m.name) === entry.key).length;
          const busy = justLogged?.key === entry.key && isBusy(justLogged);
          return (
            <Pressable
              key={entry.key}
              onPress={() => tap(entry)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`${entry.name}, ${count} logged this day`}
              accessibilityHint="Logs one more"
              accessibilityActions={[{ name: 'activate' }, { name: 'decrement', label: `Remove one ${entry.name}` }]}
              onAccessibilityAction={({ nativeEvent }) => (nativeEvent.actionName === 'decrement' ? remove(entry) : add(entry))}
              accessibilityState={{ busy }}>
              {({ pressed }) => (
                <View style={[styles.slot, pressed && styles.slotPressed]}>
                  <HandText size={16} color="textTertiary" style={styles.slotIndex}>
                    {i + 1}
                  </HandText>
                  {count > 0 ? (
                    <View style={styles.dayCount}>
                      <AppText variant="caption" color="onAccent" style={styles.dayCountText}>
                        {count}
                      </AppText>
                    </View>
                  ) : null}
                  <MealIcon meal={entry.latest} size={36} />
                  <AppText variant="caption" numberOfLines={2} style={styles.slotName}>
                    {entry.name}
                  </AppText>
                  {busy ? <View style={styles.slotBusy} /> : null}
                </View>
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
            <View style={[styles.slot, styles.slotEmpty]}>
              <HandText size={16} color="textTertiary" style={styles.slotIndex}>
                {entries.length + i + 1}
              </HandText>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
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
    ...card(colors),
    borderWidth: border.touch,
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    padding: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  slotEmpty: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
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
  // How many are logged on the selected day.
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
}));
