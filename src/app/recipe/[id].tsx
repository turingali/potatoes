import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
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
import { Icon, type IconName } from '@/components/icon';
import { ListGroup } from '@/components/list-group';
import { macroA11y } from '@/components/macro-line';
import { photoSource } from '@/components/meal-photo';
import { SegmentedControl } from '@/components/segmented-control';
import { Skeleton } from '@/components/skeleton';
import { StateMessage } from '@/components/state-message';
import { colors, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { ingredientIcon } from '@/lib/ingredient-icon';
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

type RecipeTab = 'ingredients' | 'method';

function ReadyRecipe({ recipe }: { recipe: Recipe }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const remove = useDeleteAndClose(recipe);
  const save = useSaveAsMeal(recipe);
  const [tab, setTab] = useState<RecipeTab>('ingredients');
  const [servings, setServings] = useState(recipe.servings);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const factor = servings / recipe.servings;

  const cover = recipe.cover ?? recipe.images[0];
  const others = recipe.images.filter((i) => i.id !== cover?.id);

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, styles.readyContent]}>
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

        <View style={styles.titleBlock}>
          <AppText variant="title" accessibilityRole="header">
            {recipe.title}
          </AppText>
          <SourceLink recipe={recipe} />
        </View>

        <NutritionCard recipe={recipe} />

        <View style={styles.section}>
          <SegmentedControl<RecipeTab>
            segments={[
              { key: 'ingredients', label: 'Ingredients', count: recipe.ingredients.length },
              { key: 'method', label: 'Method', count: recipe.steps.length },
            ]}
            selected={tab}
            onSelect={setTab}
          />

          <Animated.View key={tab} entering={FadeIn.duration(160)} style={styles.section}>
            {tab === 'ingredients' ? (
              <>
                <View style={styles.servingsRow}>
                  <AppText variant="caption" color="textSecondary" style={styles.flex}>
                    {checked.size > 0
                      ? `${checked.size} of ${recipe.ingredients.length} ready`
                      : 'Tap to tick off what you have'}
                  </AppText>
                  <ServingsStepper value={servings} onChange={setServings} />
                </View>
                <ListGroup inset={spacing.lg + 22 + spacing.md + 24 + spacing.md}>
                  {recipe.ingredients.map((item) => (
                    <IngredientRow
                      key={item.id}
                      name={item.name}
                      amount={formatAmount(Math.round(item.amount * factor * 100) / 100, item.unit)}
                      checked={checked.has(item.id)}
                      onToggle={() => toggle(item.id)}
                    />
                  ))}
                </ListGroup>
              </>
            ) : recipe.steps.length > 0 ? (
              <ListGroup inset={spacing.lg}>
                {recipe.steps.map((step, i) => (
                  <View key={i} style={styles.step}>
                    <AppText variant="caption" color="textTertiary" tabular style={styles.stepNumber}>
                      {String(i + 1).padStart(2, '0')}
                    </AppText>
                    <AppText variant="body" style={styles.flex}>
                      {step}
                    </AppText>
                  </View>
                ))}
              </ListGroup>
            ) : (
              <AppText variant="body" color="textSecondary" style={styles.center}>
                The video didn’t spell out a method. Add one in Edit.
              </AppText>
            )}
          </Animated.View>
        </View>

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

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.flex}>
          {save.saved ? (
            <Button label="Saved · View in Saved" icon="check" variant="secondary" onPress={() => router.push('/saved')} />
          ) : (
            <Button label="Save as meal" icon="bookmark" onPress={save.run} loading={save.pending} />
          )}
        </View>
        <IconButton
          icon="edit"
          label="Edit recipe"
          onPress={() => router.push({ pathname: '/recipe-edit', params: { id: recipe.id } })}
        />
        <IconButton icon="trash" label="Delete recipe" tone="danger" onPress={remove.confirm} disabled={remove.pending} />
      </View>
    </View>
  );
}

/** Calories per serving up top, where they come from (a protein/carbs/fat bar), then each macro. */
function NutritionCard({ recipe }: { recipe: Recipe }) {
  const per = recipe.servings;
  const g = {
    proteinG: recipe.totals.proteinG / per,
    carbsG: recipe.totals.carbsG / per,
    fatG: recipe.totals.fatG / per,
    fiberG: recipe.totals.fiberG / per,
  };
  const kcal = recipe.totals.kcal / per;
  const hasKcal = recipe.totals.itemsMissingKcal < recipe.ingredients.length;
  // Share of energy from each macro (4/4/9 kcal per gram), for the bar.
  const energy = [
    { key: 'protein', value: g.proteinG * 4, color: colors.protein },
    { key: 'carbs', value: g.carbsG * 4, color: colors.carbs },
    { key: 'fat', value: g.fatG * 9, color: colors.fat },
  ];
  const energyTotal = energy.reduce((sum, e) => sum + e.value, 0);
  const macros = [
    { label: 'Protein', grams: g.proteinG, color: colors.protein },
    { label: 'Carbs', grams: g.carbsG, color: colors.carbs },
    { label: 'Fat', grams: g.fatG, color: colors.fat },
    { label: 'Fiber', grams: g.fiberG, color: colors.fiber },
  ];

  return (
    <View
      style={styles.nutrition}
      accessible
      accessibilityLabel={`Per serving: ${hasKcal ? `${Math.round(kcal)} calories, ` : 'calories unknown, '}${macroA11y(g)}`}>
      <View style={styles.kcalRow}>
        <AppText variant="title" tabular>
          {hasKcal ? formatNumber(Math.round(kcal)) : '–'}
        </AppText>
        <AppText variant="label" color="textSecondary" style={styles.flex}>
          kcal
        </AppText>
        <AppText variant="caption" color="textTertiary">
          per serving
        </AppText>
      </View>

      {energyTotal > 0 ? (
        <View style={styles.energyBar}>
          {energy.map((e) =>
            e.value > 0 ? <View key={e.key} style={{ flex: e.value / energyTotal, backgroundColor: e.color }} /> : null,
          )}
        </View>
      ) : null}

      <View style={styles.macros}>
        {macros.map((m) => (
          <View key={m.label} style={styles.macro}>
            <View style={styles.macroLabel}>
              <View style={[styles.macroDot, { backgroundColor: m.color }]} />
              <AppText variant="caption" color="textSecondary">
                {m.label}
              </AppText>
            </View>
            <AppText variant="label" tabular>
              {formatNumber(Math.round(m.grams * 10) / 10)} g
            </AppText>
          </View>
        ))}
      </View>

      {recipe.totals.itemsMissingKcal > 0 && hasKcal ? (
        <AppText variant="caption" color="textTertiary">
          A few ingredients have no calories yet, so this may run a little low.
        </AppText>
      ) : null}
    </View>
  );
}

function IngredientRow({
  name,
  amount,
  checked,
  onToggle,
}: {
  name: string;
  amount: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={`${name}, ${amount}`}
      style={({ pressed }) => [styles.ingredient, pressed && styles.pressed]}>
      <Icon name={checked ? 'checkCircle' : 'circle'} size={22} color={checked ? 'accent' : 'textTertiary'} />
      <AppText style={styles.emoji} importantForAccessibility="no">
        {ingredientIcon(name)}
      </AppText>
      <AppText
        variant="body"
        color={checked ? 'textTertiary' : 'text'}
        style={[styles.flex, checked && styles.struck]}
        numberOfLines={2}>
        {name}
      </AppText>
      <AppText variant="label" color={checked ? 'textTertiary' : 'textSecondary'} tabular>
        {amount}
      </AppText>
    </Pressable>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  tone,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name={icon} size={20} color={tone === 'danger' ? 'danger' : 'text'} />
    </Pressable>
  );
}

function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const step = (d: number) => onChange(Math.min(100, Math.max(1, Math.round(value) + d)));
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={`Ingredients for ${formatServings(value)}`}>
      <StepButton icon="minus" label="Fewer servings" onPress={() => step(-1)} disabled={value <= 1} />
      <AppText variant="label" tabular style={styles.stepperValue}>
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
      <Icon name={icon} size={14} color="text" />
    </Pressable>
  );
}

const HANDLE = /^[A-Za-z0-9._]{1,30}$/;

/** "@username" (opens the reel in Instagram); older imports stored a display name, so those just say "Instagram". */
function SourceLink({ recipe }: { recipe: Recipe }) {
  const source = recipe.source;
  if (!source) {
    return (
      <AppText variant="caption" color="textSecondary">
        From a video you uploaded
      </AppText>
    );
  }
  const handle = source.author && HANDLE.test(source.author) ? `@${source.author}` : null;
  return (
    <Pressable
      onPress={() => void Linking.openURL(source.url)}
      hitSlop={8}
      accessibilityRole="link"
      accessibilityLabel={`Open the reel${handle ? ` by ${handle}` : ''} on Instagram`}
      style={({ pressed }) => [styles.source, pressed && styles.dim]}>
      <AppText variant="label" color="accent" numberOfLines={1}>
        {handle ?? 'View on Instagram'}
      </AppText>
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
  readyContent: {
    paddingBottom: spacing.xxl,
  },
  section: {
    gap: spacing.md,
  },
  titleBlock: {
    gap: spacing.xs,
  },
  cover: {
    width: '100%',
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  source: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  dim: {
    opacity: 0.6,
  },
  // Nutrition card
  nutrition: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  kcalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  energyBar: {
    flexDirection: 'row',
    height: 6,
    gap: 2,
    borderRadius: 3,
    overflow: 'hidden',
  },
  macros: {
    flexDirection: 'row',
  },
  macro: {
    flex: 1,
    gap: 2,
  },
  macroLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  macroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  // Ingredients
  servingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  ingredient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  emoji: {
    width: 24,
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperValue: {
    minWidth: 82,
    textAlign: 'center',
  },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Method
  step: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  stepNumber: {
    width: 20,
    paddingTop: 3,
  },
  strip: {
    gap: spacing.sm,
  },
  still: {
    height: 140,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  // Bottom bar
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: 0.4,
  },
});
