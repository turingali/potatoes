import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListSupplements } from '@/api/generated/endpoints';
import type { Supplement } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { useTabBarSpace } from '@/components/tab-bar';
import { radius, spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { formatDose, hasSupplementNutrition, nutritionSummary } from '@/lib/supplements';
import { themedStyles, useColors } from '@/lib/theme';

export default function SupplementsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const hideTabBar = useHideTabBarOnScroll();
  const query = useListSupplements();
  const supplements = query.data?.supplements ?? [];

  const add = () => router.push('/supplement');
  const edit = (s: Supplement) => router.push({ pathname: '/supplement', params: { id: s.id } });

  return (
    <ScrollView
      {...hideTabBar}
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.lg, paddingBottom: tabBarSpace },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          tintColor={colors.textSecondary}
        />
      }>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="title" accessibilityRole="header">
            Supplements
          </AppText>
          <AppText variant="body" color="textSecondary">
            Tick them off each day on Today
          </AppText>
        </View>
        {supplements.length > 0 ? (
          <Button label="Add" icon="add" variant="secondary" compact onPress={add} />
        ) : null}
      </View>

      {query.isPending ? (
        <View style={styles.list}>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} height={72} rounded={radius.lg} />
          ))}
        </View>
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
        <View style={styles.card}>
          {supplements.map((s, i) => {
            const nutrition = nutritionSummary(s);
            return (
              <Pressable
                key={s.id}
                onPress={() => edit(s)}
                accessibilityRole="button"
                accessibilityLabel={`${s.displayName}, ${formatDose(s.doseAmount, s.doseUnit)}${nutrition ? `, ${nutrition}` : ''}`}
                accessibilityHint="Opens it to edit"
                style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}>
                <View style={styles.iconWrap}>
                  <Icon name="pill" size={18} color="accent" />
                </View>
                <View style={styles.flex}>
                  <AppText variant="body" numberOfLines={1}>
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
                <Icon name="chevronRight" size={14} color="textTertiary" />
              </Pressable>
            );
          })}
        </View>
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
    gap: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  list: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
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
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
