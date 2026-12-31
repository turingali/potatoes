import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { FoodPicture } from '@/components/food-picture';
import { MealIcon } from '@/components/meal-icon';
import { faded, spacing } from '@/constants/theme';
import type { HotbarEntry } from '@/lib/game';
import { isBusy, logAgain, mealKey, removeLast, useJustLogged } from '@/lib/log-again';
import { toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';
import { useDoubleTap } from '@/lib/use-double-tap';

const ROOM = { width: 82, height: 68 };

/** Your most-logged meals as slots, for the selected day: a tap logs one more, a double tap removes the latest. */
export function Hotbar({ entries, day, dayMeals }: { entries: HotbarEntry[]; day: Date; dayMeals: Meal[] }) {
  const styles = useStyles();
  const router = useRouter();
  const justLogged = useJustLogged();
  const tap = useDoubleTap();
  const isLogged = (entry: HotbarEntry) => dayMeals.some((m) => mealKey(m.name) === entry.key);

  const add = ({ latest, photo }: HotbarEntry) =>
    logAgain({ name: latest.name, items: latest.items, photo: photo && { kind: 'saved', photo } }, day);
  const remove = (entry: HotbarEntry) => removeLast(entry.name, day, dayMeals);
  if (!entries.length) return null;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">
          Quick add
        </AppText>
        <Pressable hitSlop={8} accessibilityRole="button" onPress={() => router.push({ pathname: '/log-meal', params: { date: toDayParam(day) } })}>
          <AppText variant="label" color="accent">All foods ›</AppText>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.slots}
        style={styles.bleed}>
        {entries.map((entry) => {
          const count = dayMeals.filter((m) => mealKey(m.name) === entry.key).length;
          const busy = justLogged?.key === entry.key && isBusy(justLogged);
          return (
            <Pressable
              key={entry.key}
              onPress={() => tap(entry.key, () => add(entry), () => remove(entry))}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`${entry.name}, ${count} logged this day`}
              accessibilityHint="Logs one more"
              accessibilityActions={[{ name: 'activate' }, { name: 'decrement', label: `Remove one ${entry.name}` }]}
              onAccessibilityAction={({ nativeEvent }) => (nativeEvent.actionName === 'decrement' ? remove(entry) : add(entry))}
              accessibilityState={{ busy }}>
              {({ pressed }) => (
                <View style={[styles.slot, pressed && styles.slotPressed]}>
                  <View style={styles.picture}>
                    {entry.photo ? <FoodPicture photo={entry.photo} room={ROOM} round={64} /> : <MealIcon meal={entry.latest} size={52} />}
                  </View>
                  {count > 0 ? (
                    <View style={styles.dayCount}>
                      <AppText variant="caption" color="onAccent" style={styles.dayCountText}>
                        {count}
                      </AppText>
                    </View>
                  ) : null}
                  <AppText variant="label" numberOfLines={2} style={styles.slotName}>
                    {entry.name}
                  </AppText>
                  {busy ? <View style={styles.slotBusy} /> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      {entries.some(isLogged) ? (
        <AppText variant="caption" color="textSecondary">Double tap to remove</AppText>
      ) : null}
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
    width: ROOM.width,
    alignItems: 'center',
    gap: spacing.xs,
  },
  picture: {
    ...ROOM,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPressed: { opacity: faded.pressed },
  slotName: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 18,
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
