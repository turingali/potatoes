import { useQueryClient } from '@tanstack/react-query';
import { isToday, setHours, startOfDay } from 'date-fns';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import {
  useCreateSupplementIntake,
  useDeleteSupplementIntake,
  useListSupplements,
} from '@/api/generated/endpoints';
import type { SupplementIntake } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { SUPPLEMENT_INTAKES_KEY } from '@/lib/query-client';
import { formatDose, type DoseUnit } from '@/lib/supplements';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { showAlert } from './dialog';
import { Icon } from './icon';
import { Skeleton } from './skeleton';

type Props = {
  day: Date;
  /** Intakes already loaded for `day`. */
  intakes: SupplementIntake[];
};

type Row = {
  supplementId: string;
  name: string;
  dose: string;
  /** The day's intake for this supplement, if taken. */
  intake?: SupplementIntake;
  /** False for supplements removed from the stack that still have an intake that day. */
  inStack: boolean;
};

/** Daily check-off: one row per supplement in the stack; tap to mark taken or undo. Its last row opens the stack. */
export function SupplementsCard({ day, intakes }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const stack = useListSupplements();
  const createIntake = useCreateSupplementIntake();
  const deleteIntake = useDeleteSupplementIntake();
  const [pendingId, setPendingId] = useState<string | null>(null);

  if (stack.isPending) return <Skeleton height={120} rounded={radius.lg} />;
  if (stack.isError) {
    return (
      <View style={[styles.card, styles.prompt]}>
        <View style={styles.promptText}>
          <AppText variant="label">Couldn’t load your supplements</AppText>
          <AppText variant="caption" color="textSecondary">
            {describeError(stack.error)}
          </AppText>
        </View>
        <Button label="Try again" variant="secondary" compact onPress={() => void stack.refetch()} />
      </View>
    );
  }

  const supplements = stack.data.supplements;
  const latestIntake = (supplementId: string) =>
    intakes.filter((i) => i.supplementId === supplementId).at(-1);

  const rows: Row[] = supplements.map((s) => ({
    supplementId: s.id,
    name: s.displayName,
    dose: formatDose(s.doseAmount, s.doseUnit),
    intake: latestIntake(s.id),
    inStack: true,
  }));
  // Supplements taken that day but since removed from the stack still show, ticked.
  for (const i of intakes) {
    if (!rows.some((r) => r.supplementId === i.supplementId)) {
      rows.push({
        supplementId: i.supplementId,
        name: i.displayName,
        dose: formatDose(i.doseAmount, i.doseUnit as DoseUnit),
        intake: latestIntake(i.supplementId),
        inStack: false,
      });
    }
  }

  if (rows.length === 0) {
    return (
      <View style={[styles.card, styles.prompt]}>
        <View style={styles.promptText}>
          <AppText variant="label">Supplements</AppText>
          <AppText variant="caption" color="textSecondary">
            Track whey, creatine or vitamins and tick them off daily.
          </AppText>
        </View>
        <Button
          label="Add"
          icon="add"
          variant="secondary"
          compact
          onPress={() => router.push('/supplement')}
        />
      </View>
    );
  }

  const taken = rows.filter((r) => r.intake).length;

  const toggle = async (row: Row) => {
    setPendingId(row.supplementId);
    try {
      if (row.intake) {
        await deleteIntake.mutateAsync({ id: row.intake.id });
      } else {
        // Today: now. Past days: midday, so it lands inside that day in any timezone shift.
        const takenAt = isToday(day) ? new Date() : setHours(startOfDay(day), 12);
        await createIntake.mutateAsync({
          data: { supplementId: row.supplementId, takenAt: takenAt.toISOString() },
        });
        track('supplement_taken');
      }
      await queryClient.invalidateQueries({ queryKey: SUPPLEMENT_INTAKES_KEY });
    } catch (e) {
      showAlert(row.intake ? 'Couldn’t undo' : 'Couldn’t mark as taken', describeError(e));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <AppText variant="heading" accessibilityRole="header">
          Supplements
        </AppText>
        <AppText variant="label" color="textSecondary" tabular>
          {taken} of {rows.length} taken
        </AppText>
      </View>
      <View style={styles.card}>
        {rows.map((row, i) => {
          const isTaken = !!row.intake;
          const pending = pendingId === row.supplementId;
          const disabled = pending || (!row.inStack && !isTaken);
          return (
            <Pressable
              key={row.supplementId}
              onPress={() => toggle(row)}
              disabled={disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isTaken, busy: pending, disabled }}
              accessibilityLabel={`${row.name}, ${row.dose}`}
              accessibilityHint={isTaken ? 'Tap to undo' : 'Tap to mark as taken'}
              style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}>
              <View style={styles.check}>
                {pending ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Icon
                    name={isTaken ? 'checkCircle' : 'circle'}
                    size={24}
                    color={isTaken ? 'accent' : 'textTertiary'}
                  />
                )}
              </View>
              <View style={styles.flex}>
                <AppText variant="body" color={isTaken ? 'textSecondary' : 'text'} numberOfLines={1}>
                  {row.name}
                </AppText>
                <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                  {row.dose}
                  {!row.inStack ? ' · removed from stack' : ''}
                </AppText>
              </View>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => router.push('/supplements')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
          <View style={styles.check}>
            <Icon name="add" size={20} color="textSecondary" />
          </View>
          <AppText variant="label" color="textSecondary" style={styles.flex}>
            Add or edit supplements
          </AppText>
          <Icon name="chevronRight" size={14} color="textTertiary" />
        </Pressable>
      </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  promptText: {
    flex: 1,
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  check: {
    width: 28,
    alignItems: 'center',
  },
}));
