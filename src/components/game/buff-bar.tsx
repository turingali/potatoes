import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Sketch } from '@/components/hand-drawn';
import { border, radius, spacing } from '@/constants/theme';
import { timeLeftToday, type Buff } from '@/lib/game';
import { themedStyles } from '@/lib/theme';

/** Status effects for the day. Goal buffs show faded until earned. */
export function BuffBar({ buffs, isToday }: { buffs: Buff[]; isToday: boolean }) {
  const styles = useStyles();
  const active = buffs.filter((b) => b.active).length;
  const timeLeft = timeLeftToday();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">
          {isToday ? 'Today’s boosts' : 'Boosts'}
        </AppText>
        <AppText variant="label" color="textSecondary">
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
              <Sketch name={b.sketch} size={30} />
            </View>
            <View>
              <AppText variant="label" color={b.active ? 'text' : 'textSecondary'}>
                {b.name}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {b.active ? (isToday ? 'Active' : 'Earned') : b.progress}
              </AppText>
            </View>
          </View>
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
    borderWidth: border.hold,
    borderColor: colors.border,
    borderRadius: radius.md,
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
    borderRadius: radius.sm,
  },
  buffIconInactive: {
    opacity: 0.5,
  },
}));
