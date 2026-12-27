import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { PixelFrame, PixelText, SegmentBar, Sprite } from '@/components/pixel';
import { DAILY_PROTEIN_GOAL } from '@/constants/goals';
import { spacing } from '@/constants/theme';
import type { BossDay, weeklyBoss } from '@/lib/game';
import { themedStyles, useColors } from '@/lib/theme';

type Boss = ReturnType<typeof weeklyBoss>;

/** This week's boss. Each day you hit your protein goal is one hit. */
export function BossCard({ boss }: { boss: Boss }) {
  const colors = useColors();
  const styles = useStyles();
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

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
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
}));
