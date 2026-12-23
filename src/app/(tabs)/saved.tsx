import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { useListRecipes, useListSavedMeals } from '@/api/generated/endpoints';
import type { SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { RecipeList } from '@/components/recipe-list';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { useTabBarSpace } from '@/components/tab-bar';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumber, mealTypeForTime, toDayParam } from '@/lib/meals';

type Section = 'meals' | 'recipes';

/** Imports still running are checked on this often while the list is open. */
const POLL_MS = 5000;

export default function SavedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const [section, setSection] = useState<Section>('meals');
  const query = useListSavedMeals();
  const saved = query.data?.savedMeals ?? [];
  const recipes = useListRecipes({
    query: {
      enabled: section === 'recipes',
      refetchInterval: (q) => (q.state.data?.recipes.some((r) => r.status === 'processing') ? POLL_MS : false),
    },
  });
  const showingRecipes = section === 'recipes';
  const active = showingRecipes ? recipes : query;

  const createSaved = () => router.push('/saved-meal');
  const editSaved = (s: SavedMeal) => router.push({ pathname: '/saved-meal', params: { id: s.id } });
  const logSaved = (s: SavedMeal) => {
    const now = new Date();
    router.push({
      pathname: '/log-meal',
      params: { savedId: s.id, date: toDayParam(now), mealType: mealTypeForTime(now) },
    });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.lg, paddingBottom: tabBarSpace },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={active.isRefetching}
          onRefresh={() => void active.refetch()}
          tintColor={colors.textSecondary}
        />
      }>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="title" accessibilityRole="header">
            Saved
          </AppText>
          <AppText variant="body" color="textSecondary">
            {showingRecipes ? 'Recipes from cooking reels' : 'Tap a meal to log it now'}
          </AppText>
        </View>
        {showingRecipes ? (
          recipes.data?.recipes.length ? (
            <Button label="Import" icon="recipe" variant="secondary" compact onPress={() => router.push('/import-recipe')} />
          ) : null
        ) : saved.length > 0 ? (
          <Button label="New" icon="add" variant="secondary" compact onPress={createSaved} />
        ) : null}
      </View>

      <View style={styles.chips} accessibilityRole="tablist">
        <Chip label="Meals" selected={!showingRecipes} onPress={() => setSection('meals')} />
        <Chip label="Recipes" selected={showingRecipes} onPress={() => setSection('recipes')} />
      </View>

      {showingRecipes ? (
        <RecipeList
          recipes={recipes.data?.recipes}
          pending={recipes.isPending}
          error={recipes.error}
          retry={() => void recipes.refetch()}
        />
      ) : query.isPending ? (
        <View style={styles.list}>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} height={76} rounded={radius.lg} />
          ))}
        </View>
      ) : query.isError ? (
        <StateMessage
          title="Couldn’t load saved meals"
          description={describeError(query.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: () => void query.refetch() }}
        />
      ) : saved.length === 0 ? (
        <StateMessage
          title="No saved meals yet"
          description="Save meals you eat often, like your morning oats, and log them in one tap."
          action={{ label: 'Create saved meal', icon: 'add', onPress: createSaved }}
        />
      ) : (
        <View style={styles.list}>
          {saved.map((s) => (
            <SavedMealCard key={s.id} saved={s} onLog={() => logSaved(s)} onEdit={() => editSaved(s)} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function SavedMealCard({
  saved,
  onLog,
  onEdit,
}: {
  saved: SavedMeal;
  onLog: () => void;
  onEdit: () => void;
}) {
  const items = saved.items.map((i) => i.name).join(', ');
  const hasKcal = saved.totals.itemsMissingKcal < saved.items.length;
  const kcal = hasKcal ? `${formatNumber(saved.totals.kcal)} kcal` : null;

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onLog}
        accessibilityRole="button"
        accessibilityLabel={`Log ${saved.name}${kcal ? `, ${kcal}` : ''}: ${items}`}
        accessibilityHint="Opens it ready to log"
        style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <AppText variant="heading" numberOfLines={1} style={styles.flex}>
              {saved.name}
            </AppText>
            {kcal ? (
              <AppText variant="label" tabular>
                {kcal}
              </AppText>
            ) : null}
          </View>
          <AppText variant="caption" color="textSecondary" numberOfLines={2}>
            {items}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        onPress={onEdit}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${saved.name}`}
        style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
        <Icon name="edit" size={18} color="textSecondary" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: -spacing.md,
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
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardMain: {
    flex: 1,
    padding: spacing.lg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  editButton: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
});
