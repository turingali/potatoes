import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import {
  getGetRecipeQueryKey,
  useCreateSavedMeal,
  useDeleteRecipe,
  useGetRecipe,
  useRetryRecipe,
} from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookingLoader } from '@/components/cooking-loader';
import { showAlert } from '@/components/dialog';
import { GentleError } from '@/components/gentle-error';
import { Icon } from '@/components/icon';
import { MacroLine, macroA11y } from '@/components/macro-line';
import { photoSource } from '@/components/meal-photo';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { colors, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { scaledItems, validateMealForm } from '@/lib/meal-form';
import { formatAmount, formatNumber } from '@/lib/meals';
import { RECIPES_KEY, SAVED_MEALS_LIST_KEY } from '@/lib/query-client';
import { FAILURE_COPY, formatServings, pickVideo, retryWithVideo } from '@/lib/recipes';

/** How often to check on an import that's still running. */
const POLL_MS = 3000;

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id, {
    query: { refetchInterval: (q) => (q.state.data?.status === 'processing' ? POLL_MS : false) },
  });
  const recipe = query.data;
  useImportFinished(recipe);

  return (
    <>
      <Stack.Screen options={{ title: recipe?.status === 'ready' ? recipe.title : 'Recipe' }} />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <StateMessage
          title="Couldn’t load this recipe"
          description={describeError(query.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: () => void query.refetch() }}
        />
      ) : query.data.status === 'ready' ? (
        <ReadyRecipe recipe={query.data} />
      ) : (
        <PendingRecipe recipe={query.data} />
      )}
    </>
  );
}

/** Refreshes the list and records the outcome when an import finishes while it's open. */
function useImportFinished(recipe: Recipe | undefined) {
  const queryClient = useQueryClient();
  const previous = useRef(recipe?.status);
  useEffect(() => {
    if (!recipe) return;
    if (previous.current === 'processing' && recipe.status !== 'processing') {
      void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
      track('recipe_imported', { ok: recipe.status === 'ready', failure: recipe.failure ?? undefined });
    }
    previous.current = recipe.status;
  }, [recipe, queryClient]);
}

function Loading() {
  return (
    <View style={styles.content}>
      <Skeleton height={220} rounded={radius.lg} />
      <Skeleton height={28} width="70%" />
      <Skeleton height={60} />
    </View>
  );
}

/** Still importing, or the import failed. */
function PendingRecipe({ recipe }: { recipe: Recipe }) {
  const queryClient = useQueryClient();
  const retry = useRetryRecipe();
  const [uploading, setUploading] = useState(false);
  const remove = useDeleteAndClose(recipe);

  const show = (updated: Recipe) => queryClient.setQueryData(getGetRecipeQueryKey(updated.id), updated);

  const uploadVideo = async () => {
    try {
      const video = await pickVideo();
      if (!video) return;
      setUploading(true);
      track('recipe_import_started', { source: 'retry_upload' });
      show(await retryWithVideo(recipe.id, video));
    } catch (e) {
      showAlert('The video didn’t upload', describeError(e));
    } finally {
      setUploading(false);
    }
  };

  const tryAgain = () => {
    track('recipe_import_started', { source: 'retry' });
    retry.mutate(
      { id: recipe.id },
      { onSuccess: show, onError: (e) => showAlert('That didn’t go through', `${describeError(e)} Give it another try in a moment.`) },
    );
  };

  if (recipe.status === 'processing') {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <CookingLoader />
        <SourceLink recipe={recipe} />
      </ScrollView>
    );
  }

  const copy = FAILURE_COPY[recipe.failure ?? 'error'];
  const busy = uploading || retry.isPending || remove.pending;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GentleError title={copy.title} body={copy.body}>
        {copy.upload ? (
          <Button label="Upload the video" icon="video" onPress={() => void uploadVideo()} loading={uploading} disabled={busy} />
        ) : null}
        <Button
          label="Try again"
          icon="refresh"
          variant={copy.upload ? 'secondary' : 'primary'}
          onPress={tryAgain}
          loading={retry.isPending}
          disabled={busy}
        />
        <Button label="Remove this import" icon="trash" variant="danger" onPress={remove.confirm} disabled={busy} />
      </GentleError>
      <SourceLink recipe={recipe} />
    </ScrollView>
  );
}

function ReadyRecipe({ recipe }: { recipe: Recipe }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const remove = useDeleteAndClose(recipe);
  const [servings, setServings] = useState(recipe.servings);
  const factor = servings / recipe.servings;

  const per = recipe.servings;
  const perServing = {
    kcal: recipe.totals.kcal / per,
    proteinG: recipe.totals.proteinG / per,
    carbsG: recipe.totals.carbsG / per,
    fatG: recipe.totals.fatG / per,
    fiberG: recipe.totals.fiberG / per,
  };
  const hasKcal = recipe.totals.itemsMissingKcal < recipe.ingredients.length;
  const cover = recipe.cover ?? recipe.images[0];
  const others = recipe.images.filter((i) => i.id !== cover?.id);

  const save = useSaveAsMeal(recipe);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
      {cover ? (
        <Image
          source={photoSource(cover)}
          style={[styles.cover, { aspectRatio: clampRatio(cover.width, cover.height) }]}
          contentFit="cover"
          transition={150}
          accessibilityIgnoresInvertColors
          accessible={false}
        />
      ) : null}

      <View style={styles.section}>
        <AppText variant="title" accessibilityRole="header">
          {recipe.title}
        </AppText>
        <SourceLink recipe={recipe} />
      </View>

      <View
        style={styles.card}
        accessible
        accessibilityLabel={`Per serving: ${hasKcal ? `${Math.round(perServing.kcal)} calories, ` : ''}${macroA11y(perServing)}`}>
        <View style={styles.cardRow}>
          <AppText variant="label" color="textSecondary" style={styles.flex}>
            Per serving
          </AppText>
          {hasKcal ? (
            <AppText variant="heading" tabular>
              {formatNumber(Math.round(perServing.kcal))} kcal
            </AppText>
          ) : null}
        </View>
        <MacroLine grams={perServing} />
        {recipe.totals.itemsMissingKcal > 0 && hasKcal ? (
          <AppText variant="caption" color="textSecondary">
            Some ingredients have no calories, so this may be low.
          </AppText>
        ) : null}
      </View>

      <View style={styles.actions}>
        {save.saved ? (
          <Button label="Saved to meals · Open" icon="check" variant="secondary" onPress={() => router.push('/saved')} />
        ) : (
          <Button label="Save as meal" icon="bookmark" onPress={save.run} loading={save.pending} />
        )}
        <AppText variant="caption" color="textSecondary" style={styles.center}>
          {save.saved
            ? 'It’s in Saved › Meals. Tap it there to log it any day.'
            : `Saves one serving${hasKcal ? ` (${formatNumber(Math.round(perServing.kcal))} kcal)` : ''} to Saved, ready to log in one tap.`}
        </AppText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label="Edit"
              icon="edit"
              variant="secondary"
              onPress={() => router.push({ pathname: '/recipe-edit', params: { id: recipe.id } })}
            />
          </View>
          <View style={styles.flex}>
            <Button label="Delete" icon="trash" variant="danger" onPress={remove.confirm} loading={remove.pending} />
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.cardRow}>
          <AppText variant="heading" accessibilityRole="header" style={styles.flex}>
            Ingredients
          </AppText>
          <ServingsStepper value={servings} onChange={setServings} />
        </View>
        <View style={styles.list}>
          {recipe.ingredients.map((item, i) => (
            <View key={item.id} style={[styles.ingredient, i === recipe.ingredients.length - 1 && styles.last]}>
              <AppText variant="body" style={styles.flex}>
                {item.name}
              </AppText>
              <AppText variant="body" color="textSecondary" tabular>
                {formatAmount(Math.round(item.amount * factor * 100) / 100, item.unit)}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      {recipe.steps.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            Steps
          </AppText>
          {recipe.steps.map((step, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.stepNumber}>
                <AppText variant="label" color="accentPressed" tabular>
                  {i + 1}
                </AppText>
              </View>
              <AppText variant="body" style={styles.flex}>
                {step}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {others.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {others.map((img) => (
            <Image
              key={img.id}
              source={photoSource(img)}
              style={[styles.still, { aspectRatio: clampRatio(img.width, img.height) }]}
              contentFit="cover"
              accessible={false}
            />
          ))}
        </ScrollView>
      ) : null}

      <AppText variant="caption" color="textTertiary">
        Read from the video by AI. Amounts and nutrition are estimates; check them before you rely on them.
      </AppText>
    </ScrollView>
  );
}

function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const step = (d: number) => onChange(Math.min(100, Math.max(1, Math.round(value) + d)));
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={`Ingredients for ${formatServings(value)}`}>
      <StepButton icon="minus" label="Fewer servings" onPress={() => step(-1)} disabled={value <= 1} />
      <AppText variant="label" tabular>
        {formatServings(value)}
      </AppText>
      <StepButton icon="add" label="More servings" onPress={() => step(1)} disabled={value >= 100} />
    </View>
  );
}

function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'minus' | 'add';
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name={icon} size={16} color="text" />
    </Pressable>
  );
}

function SourceLink({ recipe }: { recipe: Recipe }) {
  const source = recipe.source;
  if (!source) {
    return (
      <AppText variant="caption" color="textSecondary">
        From a video you uploaded
      </AppText>
    );
  }
  return (
    <Pressable
      onPress={() => void Linking.openURL(source.url)}
      accessibilityRole="link"
      accessibilityLabel={`Open the reel${source.author ? ` by ${source.author}` : ''} on Instagram`}
      style={({ pressed }) => [styles.source, pressed && styles.dim]}>
      <AppText variant="label" color="accent">
        {source.author ? `@${source.author} on Instagram` : 'Open the reel on Instagram'}
      </AppText>
      <Icon name="openExternal" size={14} color="accent" />
    </Pressable>
  );
}

/** Saves one serving of the recipe as a saved meal, which can then be logged from Saved. */
function useSaveAsMeal(recipe: Recipe) {
  const queryClient = useQueryClient();
  const create = useCreateSavedMeal();
  const [saved, setSaved] = useState(false);

  const run = () => {
    const form = { name: recipe.title, mealType: 'lunch' as const, items: scaledItems(recipe.ingredients, 1 / recipe.servings) };
    const { data } = validateMealForm(form, { requireName: true });
    if (!data) {
      showAlert('This one needs a tweak first', 'Some ingredient amounts don’t add up. Open Edit, check them, then save again.');
      return;
    }
    create.mutate(
      { data: { name: data.name, items: data.items } },
      {
        onSuccess: () => {
          setSaved(true);
          track('saved_meal_created', { items: data.items.length });
          void queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
        },
        onError: (e) => showAlert('Didn’t save just yet', `${describeError(e)} Try again in a moment.`),
      },
    );
  };

  return { run, saved, pending: create.isPending };
}

/** Asks first, deletes, then leaves the screen. */
function useDeleteAndClose(recipe: Recipe) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const del = useDeleteRecipe();
  const name = recipe.status === 'ready' ? `“${recipe.title}”` : 'this import';

  const confirm = () =>
    showAlert(`Delete ${name}?`, 'Its ingredients, steps and pictures are removed. Meals you logged from it stay.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          del.mutate(
            { id: recipe.id },
            {
              onSuccess: () => {
                track('recipe_deleted');
                queryClient.removeQueries({ queryKey: getGetRecipeQueryKey(recipe.id) });
                void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
                if (router.canGoBack()) router.back();
                else router.replace({ pathname: '/saved', params: { tab: 'recipes' } });
              },
              onError: (e) => showAlert('Couldn’t delete it', describeError(e)),
            },
          ),
      },
    ]);

  return { confirm, pending: del.isPending };
}

/** Very tall or wide stills are cropped to something reasonable. */
function clampRatio(width: number, height: number) {
  const ratio = width && height ? width / height : 4 / 3;
  return Math.min(Math.max(ratio, 0.8), 1.8);
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  pending: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cover: {
    width: '100%',
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  ingredient: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  last: {
    borderBottomWidth: 0,
  },
  step: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.border,
  },
  disabled: {
    opacity: 0.4,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  dim: {
    opacity: 0.6,
  },
  strip: {
    gap: spacing.sm,
  },
  still: {
    height: 140,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
});
