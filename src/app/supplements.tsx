import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListSupplements } from '@/api/generated/endpoints';
import type { Supplement } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { ListGroup } from '@/components/list-group';
import { iconSize, radius, size, spacing } from '@/constants/theme';
import { useRouter } from '@/lib/navigation';
import { formatDose, hasSupplementNutrition, nutritionSummary } from '@/lib/supplements';
import { themedStyles, useColors } from '@/lib/theme';

/** Everything you take: add, edit or remove. Opened from Today, where it's ticked off. */
export default function SupplementsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const query = useListSupplements();
  const supplements = query.data?.supplements ?? [];

  const add = () => router.push('/supplement');
  const edit = (s: Supplement) => router.push({ pathname: '/supplement', params: { id: s.id } });

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          tintColor={colors.textSecondary}
        />
      }>
      <View style={styles.header}>
        <AppText variant="body" color="textSecondary" style={styles.flex}>
          Tick them off each day on Today
        </AppText>
        {supplements.length > 0 ? (
          <Button label="Add" icon="add" variant="secondary" compact onPress={add} />
        ) : null}
      </View>

      {query.isPending ? (
        <Skeleton height={size.row * 3} rounded={radius.lg} />
      ) : query.isError ? (
        <StateMessage
          title="Couldn’t load your supplements"
          description={describeError(query.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: () => void query.refetch() }}
        />
      ) : supplements.length === 0 ? (
        <StateMessage
          title="No supplements yet"
          description="Add what you take — whey, creatine, multivitamins — then tick them off each day."
          action={{ label: 'Add supplement', icon: 'add', onPress: add }}
        />
      ) : (
        <ListGroup inset={spacing.lg + 36 + spacing.md}>
          {supplements.map((s) => {
            const nutrition = nutritionSummary(s);
            return (
              <Pressable
                key={s.id}
                onPress={() => edit(s)}
                accessibilityRole="button"
                accessibilityLabel={`${s.displayName}, ${formatDose(s.doseAmount, s.doseUnit)}${nutrition ? `, ${nutrition}` : ''}`}
                accessibilityHint="Opens it to edit"
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.iconWrap}>
                  <Icon name="supplement" size={iconSize.md} color="accent" />
                </View>
                <View style={styles.flex}>
                  <AppText variant="row" numberOfLines={1}>
                    {s.displayName}
                  </AppText>
                  <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                    {s.categoryName} · {formatDose(s.doseAmount, s.doseUnit)}
                    {nutrition ? ` · ${nutrition}` : ''}
                  </AppText>
                  {!hasSupplementNutrition(s) ? (
                    <AppText variant="caption" color="accent" numberOfLines={1}>
                      No nutrition yet — tap to add it
                    </AppText>
                  ) : null}
                </View>
                <Icon name="chevronRight" size={iconSize.sm} color="textTertiary" />
              </Pressable>
            );
          })}
        </ListGroup>
      )}
    </ScrollView>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: size.row,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
