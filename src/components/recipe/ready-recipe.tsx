import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FOOD_ICON_WIDTH, FoodIcon } from '@/components/food-icon';
import { Icon, type IconName } from '@/components/icon';
import { ListGroup } from '@/components/list-group';
import { photoSource } from '@/components/meal-photo';
import { SegmentedControl } from '@/components/segmented-control';
import { radius, spacing } from '@/constants/theme';
import { formatAmount } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { NutritionCard } from './nutrition-card';
import { ServingsStepper } from './servings-stepper';
import { SourceLink } from './source-link';
import { useDeleteAndClose, useSaveAsMeal } from './use-recipe-actions';

type RecipeTab = 'ingredients' | 'cooking';

/** The finished recipe: nutrition, ingredients scaled to your servings, and the steps. */
export function ReadyRecipe({ recipe }: { recipe: Recipe }) {
  const styles = useStyles();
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
              { key: 'cooking', label: 'Cooking', count: recipe.steps.length },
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
                <ListGroup inset={spacing.lg + 22 + spacing.md + FOOD_ICON_WIDTH + spacing.md}>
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
            ) : (
              <CookingSteps steps={recipe.steps} />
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

function CookingSteps({ steps }: { steps: string[] }) {
  const styles = useStyles();
  if (steps.length === 0) {
    return (
      <AppText variant="body" color="textSecondary" style={styles.center}>
        The video didn’t spell out the steps. Add them in Edit.
      </AppText>
    );
  }
  return (
    <ListGroup inset={spacing.lg}>
      {steps.map((step, i) => (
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
  const styles = useStyles();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={`${name}, ${amount}`}
      style={({ pressed }) => [styles.ingredient, pressed && styles.pressed]}>
      <Icon name={checked ? 'checkCircle' : 'circle'} size={22} color={checked ? 'accent' : 'textTertiary'} />
      <FoodIcon name={name} checked={checked} />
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
  const styles = useStyles();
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

/** Very tall or wide stills are cropped to something reasonable. */
function clampRatio(width: number, height: number) {
  const ratio = width && height ? width / height : 4 / 3;
  return Math.min(Math.max(ratio, 0.8), 1.8);
}

const useStyles = themedStyles((colors) => ({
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
  struck: {
    textDecorationLine: 'line-through',
  },
  // Cooking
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
}));
