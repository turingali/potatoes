import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { HandText, SegmentBar, Sketch } from '@/components/hand-drawn';
import { border, card, radius, spacing } from '@/constants/theme';
import type { BossDay, weeklyBoss } from '@/lib/game';
import { useGoals } from '@/lib/goals';
import { themedStyles, useColors } from '@/lib/theme';

type Boss = ReturnType<typeof weeklyBoss>;

/** This week's boss. Each day you hit your protein goal is one hit. */
export function BossCard({ boss }: { boss: Boss }) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const goals = useGoals();
  return (
    <View style={styles.boss}>
      <View
        style={styles.bossTop}
        accessible
        accessibilityLabel={
          boss.defeated
            ? `Weekly boss ${boss.name}, defeated.`
            : `Weekly boss ${boss.name}, ${boss.hp} of ${boss.maxHp} HP left. Hit ${goals.proteinG} grams of protein on a day to deal one hit.`
        }>
        <View style={[styles.bossSprite, boss.defeated && styles.bossDefeated]}>
          <Sketch name="boss" size={72} />
        </View>
        <View style={styles.flex}>
          <AppText variant="caption" color="textSecondary">
            Weekly boss
          </AppText>
          <HandText size={28} numberOfLines={1}>
            {boss.name}
          </HandText>
          <View style={styles.hpRow}>
            <View style={styles.flex}>
              <SegmentBar value={boss.hp} max={boss.maxHp} segments={boss.maxHp} color={colors.accentFill} height={10} />
            </View>
            <AppText variant="caption" tabular color="textSecondary">
              HP {boss.hp}/{boss.maxHp}
            </AppText>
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
          : `Hit ${goals.proteinG} g protein on a day to deal a hit. ${boss.hp} more to win.`}
      </AppText>

      {!boss.defeated && boss.days.some((d) => d.state === 'today') ? (
        <Button label="Log a meal" variant="secondary" compact icon="add" onPress={() => router.push('/log-meal')} />
      ) : null}
    </View>
  );
}

function DayPip({ day }: { day: BossDay }) {
  const styles = useStyles();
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
          <HandText size={20} color="onAccent">
            X
          </HandText>
        ) : null}
      </View>
      <AppText variant="caption" color={day.state === 'today' ? 'text' : 'textTertiary'}>
        {format(day.date, 'EEEEE')}
      </AppText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  boss: {
    ...card(colors),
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
    borderRadius: radius.md,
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
    borderWidth: border.touch,
    borderRadius: 14,
  },
  pipHit: {
    backgroundColor: colors.accentFill,
    borderColor: colors.ink,
  },
  pipMiss: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  pipToday: {
    borderColor: colors.ink,
    borderStyle: 'dashed',
  },
  pipFuture: {
    borderColor: colors.border,
  },
}));
