import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookieShape } from '@/components/cookie-shape';
import { FoodIcon } from '@/components/food-icon';
import { Icon, type IconName } from '@/components/icon';
import { photoSource } from '@/components/meal-photo';
import { radius, spacing } from '@/constants/theme';
import { formatAmount } from '@/lib/meals';
import { themedStyles, useColors } from '@/lib/theme';

import { NutritionCard } from './nutrition-card';
import { RecipeHero } from './recipe-hero';
import { ServingsStepper } from './servings-stepper';
import { SourceLink } from './source-link';
import { useDeleteAndClose, useSaveAsMeal } from './use-recipe-actions';

/** The finished recipe: nutrition, ingredients scaled to your servings, and the steps. */
export function ReadyRecipe({ recipe }: { recipe: Recipe }) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const remove = useDeleteAndClose(recipe);
  const save = useSaveAsMeal(recipe);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [selected, select] = useState(0);
  const index = Math.min(selected, Math.max(0, recipe.steps.length - 1));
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
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <RecipeHero
            key={`${index}:${recipe.steps[index]}`}
            uri={cover?.url}
            step={recipe.steps[index]}
            index={index}
            count={recipe.steps.length}
            servings={servings}
          />
        </View>
        <AppText variant="title" style={styles.title} accessibilityRole="header">
          {recipe.title}
        </AppText>
        {recipe.steps.length ? (
          <View style={styles.row}>
            <AppText style={styles.flex} accessibilityLiveRegion="polite">
              Step {index + 1} of {recipe.steps.length}. {recipe.steps[index]}
            </AppText>
            {index > 0 ? <IconButton icon="chevronLeft" label="Previous step" onPress={() => select(index - 1)} /> : null}
            {index < recipe.steps.length - 1 ? (
              <IconButton icon="chevronRight" label="Next step" onPress={() => select(index + 1)} />
            ) : null}
          </View>
        ) : null}
        <View style={styles.ingredients}>
          {recipe.ingredients.map((item) => (
            <IngredientRow
              key={item.id}
              name={item.name}
              amount={formatAmount(Math.round(item.amount * factor * 100) / 100, item.unit)}
              checked={checked.has(item.id)}
              onToggle={() => toggle(item.id)}
            />
          ))}
        </View>
        <View style={styles.row}>
          <AppText variant="caption" style={styles.flex}>
            {checked.size > 0
              ? `${checked.size} of ${recipe.ingredients.length} ready`
              : 'Tap to tick off what you have'}
          </AppText>
          <ServingsStepper value={servings} onChange={setServings} />
        </View>
        <NutritionCard recipe={recipe} />
        <AppText variant="heading" accessibilityRole="header">Cooking</AppText>
        {recipe.steps.length === 0 ? (
          <AppText>The video didn’t spell out the steps. Add them in Edit.</AppText>
        ) : recipe.steps.map((step, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            onPress={() => {
              select(i);
              scroll.current?.scrollTo({ y: 0 });
            }}
            style={[styles.step, index === i && styles.active]}>
            <AppText variant="heading" color={index === i ? 'onAccent' : 'text'}>{i + 1}</AppText>
            <AppText style={styles.flex} color={index === i ? 'onAccent' : 'text'}>{step}</AppText>
          </Pressable>
        ))}
        <SourceLink recipe={recipe} />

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

      <View style={[styles.back, { top: insets.top + spacing.sm }]}>
        <IconButton
          icon="chevronLeft"
          label="Back"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace({ pathname: '/saved', params: { tab: 'recipes' } });
          }}
        />
      </View>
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
        <IconButton icon="trash" label="Delete recipe" onPress={remove.confirm} disabled={remove.pending} />
      </View>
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
  const styles = useStyles();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={`${name}, ${amount}`}
      style={({ pressed }) => [styles.ingredient, checked && styles.checked, pressed && styles.pressed]}>
      <FoodIcon name={name} checked={checked} />
      {checked ? <Icon name="check" size={16} color="text" /> : null}
      <AppText variant="label" color={checked ? 'text' : 'onAccent'} style={styles.pillText}>
        {name} {amount}
      </AppText>
    </Pressable>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [pressed && styles.pressed, disabled && styles.disabled]}>
      <CookieShape kind="scallop" size={48} color={colors.surface}>
        <Icon name={icon} size={20} color="text" />
      </CookieShape>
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
  back: {
    position: 'absolute',
    left: spacing.md,
  },
  flex: {
    flex: 1,
  },
  content: {
    width: '100%',
    overflow: 'hidden',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  hero: {
    marginHorizontal: -spacing.lg,
    overflow: 'hidden',
  },
  title: {
    fontFamily: 'RoundedBlack',
    fontSize: 56,
    lineHeight: 54,
    letterSpacing: -2.8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ingredients: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  ingredient: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: spacing.xs,
    minHeight: 44,
    paddingHorizontal: 13,
    paddingVertical: spacing.sm,
    borderRadius: 22,
    backgroundColor: colors.accentFill,
  },
  pillText: {
    flexShrink: 1,
    fontSize: 15.5,
  },
  checked: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  // Cooking
  step: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 24,
    backgroundColor: colors.surface,
  },
  active: {
    backgroundColor: colors.accentFill,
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
    backgroundColor: colors.background,
  },
  pressed: {
    opacity: 0.65,
  },
  disabled: {
    opacity: 0.4,
  },
}));
