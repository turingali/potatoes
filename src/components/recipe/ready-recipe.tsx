import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { DoneTick } from '@/components/done-tick';
import { FOOD_ICON_WIDTH, FoodIcon } from '@/components/food-icon';
import { HandText } from '@/components/hand-drawn';
import { Icon, type IconName } from '@/components/icon';
import { ListGroup } from '@/components/list-group';
import { photoSource } from '@/components/meal-photo';
import { Print } from '@/components/print';
import { SegmentedControl } from '@/components/segmented-control';
import { ShareSheet } from '@/components/share-card/share-sheet';
import { border, faded, iconSize, radius, size, spacing } from '@/constants/theme';
import { formatAmount, formatNumber } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { useSession } from '@/lib/session';
import { dishFromRecipe } from '@/lib/share-dish';
import { themedStyles } from '@/lib/theme';

import { NutritionCard } from './nutrition-card';
import { ServingsStepper } from './servings-stepper';
import { SourceLink } from './source-link';
import { useDeleteAndClose, useSaveAsMeal } from './use-recipe-actions';

type RecipeTab = 'ingredients' | 'cooking';

/** The finished recipe: nutrition, ingredients scaled to your servings, and the steps. */
export function ReadyRecipe({ recipe, justSaved }: { recipe: Recipe; justSaved?: boolean }) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const remove = useDeleteAndClose(recipe);
  const save = useSaveAsMeal(recipe);
  const [tab, setTab] = useState<RecipeTab>('ingredients');
  const [servings, setServings] = useState(recipe.servings);
  const [celebrating, setCelebrating] = useState(justSaved);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [sharing, setSharing] = useState(false);
  const factor = servings / recipe.servings;

  const cover = recipe.cover ?? recipe.images[0];
  const { state } = useSession();
  const cookName = state.status === 'signedIn' ? state.user.username : null;
  const about = `Serves ${formatNumber(recipe.servings)} · ${recipe.ingredients.length} ${recipe.ingredients.length === 1 ? 'ingredient' : 'ingredients'}`;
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
          <View style={styles.printBlock}>
            <Print
              tilt="-1.5deg"
              photo={
                <Image
                  source={photoSource(cover)}
                  style={styles.flex}
                  contentFit="cover"
                  transition={150}
                  accessibilityIgnoresInvertColors
                  accessible={false}
                />
              }>
              <HandText size={33} accessibilityRole="header">
                {recipe.title}
              </HandText>
              <AppText variant="caption" color="textSecondary">
                {about}
              </AppText>
            </Print>
            <SourceLink recipe={recipe} />
          </View>
        ) : (
          <View style={styles.titleBlock}>
            <AppText variant="title" accessibilityRole="header">
              {recipe.title}
            </AppText>
            <SourceLink recipe={recipe} />
          </View>
        )}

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
                <ListGroup inset={spacing.lg + iconSize.lg + spacing.md + FOOD_ICON_WIDTH + spacing.md}>
                  {recipe.ingredients.map((item) => (
                    <IngredientRow
                      key={item.id}
                      name={item.name}
                      amount={
                        item.toTaste
                          ? 'to taste'
                          : `${item.guessed ? 'about ' : ''}${formatAmount(Math.round(item.amount * factor * 100) / 100, item.unit)}`
                      }
                      checked={checked.has(item.id)}
                      onToggle={() => toggle(item.id)}
                    />
                  ))}
                </ListGroup>
              </>
            ) : (
              <CookingSteps recipe={recipe} />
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
          {recipe.written
            ? 'Nutrition is estimated by AI, so check it before you rely on it.'
            : 'Read from the video by AI. Amounts and nutrition are estimates; check them before you rely on them.'}
        </AppText>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.flex}>
          {recipe.written ? (
            <Button
              label="Share"
              icon="share"
              onPress={() => setSharing(true)}
            />
          ) : save.saved ? (
            <Button label="Saved · View in Saved" icon="check" variant="secondary" onPress={() => router.push('/saved')} />
          ) : (
            <Button label="Save as meal" icon="bookmark" onPress={save.run} loading={save.pending} />
          )}
        </View>
        {recipe.written ? (
          <IconButton
            icon={save.saved ? 'check' : 'bookmark'}
            label={save.saved ? 'Saved as a meal. View in Saved' : 'Save as meal'}
            onPress={save.saved ? () => router.push('/saved') : save.run}
            disabled={save.pending}
          />
        ) : null}
        {recipe.written ? null : (
          <IconButton icon="share" label="Share as a picture" onPress={() => setSharing(true)} />
        )}
        <IconButton
          icon="edit"
          label="Edit recipe"
          onPress={() => router.push({ pathname: '/recipe-edit', params: { id: recipe.id } })}
        />
        <IconButton icon="trash" label="Delete recipe" onPress={remove.confirm} disabled={remove.pending} />
      </View>
      <ShareSheet
        dish={dishFromRecipe(recipe, cookName)}
        visible={sharing}
        onClose={() => setSharing(false)}
        onSendLink={
          recipe.written
            ? () => {
                setSharing(false);
                router.push({ pathname: '/share-recipe', params: { id: recipe.id } });
              }
            : undefined
        }
      />
      {celebrating ? <DoneTick label="Saved" onGone={() => setCelebrating(false)} /> : null}
    </View>
  );
}

function CookingSteps({ recipe: { steps, written } }: { recipe: Recipe }) {
  const styles = useStyles();
  if (steps.length === 0) {
    return (
      <AppText variant="body" color="textSecondary" style={styles.center}>
        {written ? 'No steps yet. Add them in Edit.' : 'The video didn’t spell out the steps. Add them in Edit.'}
      </AppText>
    );
  }
  return (
    <ListGroup inset={spacing.lg}>
      {steps.map((step, i) => (
        <View key={i} style={styles.step}>
          <AppText variant="caption" color="textTertiary" style={styles.stepNumber}>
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
      <Icon name={checked ? 'checkCircle' : 'circle'} size={iconSize.lg} color={checked ? 'accent' : 'textTertiary'} />
      <FoodIcon name={name} checked={checked} />
      <AppText
        variant="row"
        color={checked ? 'textTertiary' : 'text'}
        style={[styles.flex, checked && styles.struck]}
        numberOfLines={2}>
        {name}
      </AppText>
      <AppText variant="label" color={checked ? 'textTertiary' : 'textSecondary'}>
        {amount}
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
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name={icon} size={iconSize.md} color="ink" />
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
  printBlock: {
    alignItems: 'center',
    gap: spacing.lg,
    // Its tilted corner reaches above it.
    paddingTop: spacing.sm,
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
    minHeight: size.line,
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
    paddingTop: 2,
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
    borderTopWidth: border.hold,
    borderTopColor: colors.border,
  },
  iconButton: {
    width: size.control,
    height: size.control,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: border.touch,
    borderColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: faded.off,
  },
}));
