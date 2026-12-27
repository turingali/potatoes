import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { describeError } from '@/api/client';
import { getGetRecipeQueryKey, useGetRecipe, useUpdateRecipe } from '@/api/generated/endpoints';
import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FoodRow } from '@/components/food-row';
import { Icon } from '@/components/icon';
import { photoSource } from '@/components/meal-photo';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { TextField } from '@/components/text-field';
import { radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import {
  firstInvalidItem,
  itemErrorKey,
  newItem,
  recipeToItems,
  settleAmount,
  updateItem,
  validateRecipeForm,
  type ItemField,
  type ItemFormValues,
  type RecipeFormValues,
} from '@/lib/meal-form';
import { RECIPES_KEY } from '@/lib/query-client';
import { themedStyles } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

/** Edit an imported recipe: name, servings, ingredients, steps and cover picture. ?id= */
export default function RecipeEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGetRecipe(id);
  if (query.isPending) return <LoadingSheet title="Edit recipe" />;
  if (query.isError) {
    return <ErrorSheet title="Edit recipe" message={describeError(query.error)} retry={query.refetch} />;
  }
  return <RecipeEditor key={query.data.updatedAt} recipe={query.data} />;
}

function RecipeEditor({ recipe }: { recipe: Recipe }) {
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const update = useUpdateRecipe();

  const [values, setValues] = useState<RecipeFormValues>(() => ({
    title: recipe.title,
    servings: String(recipe.servings),
    items: recipeToItems(recipe),
    steps: recipe.steps,
  }));
  const [coverId, setCoverId] = useState(recipe.cover?.id);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const allowClosing = useConfirmDiscard({ values, coverId }, update.isPending);

  const { data: parsed, errors } = validateRecipeForm(values);
  const visible = (key: string) => (touched[key] || submitted ? errors[key] : undefined);
  const touch = (key: string) => setTouched((t) => (t[key] ? t : { ...t, [key]: true }));

  const set = <K extends keyof RecipeFormValues>(key: K, value: RecipeFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const updateItemAt = (index: number, change: (item: ItemFormValues) => ItemFormValues) =>
    setValues((v) => ({ ...v, items: v.items.map((it, i) => (i === index ? change(it) : it)) }));

  const addIngredient = () => {
    const item = newItem();
    setValues((v) => ({ ...v, items: [...v.items, item] }));
    setExpandedKey(item.key);
    setJustAddedKey(item.key);
  };

  const removeIngredient = (index: number) => {
    setValues((v) => ({ ...v, items: v.items.filter((_, i) => i !== index) }));
    setTouched({}); // error keys are index-based
  };

  const setStep = (index: number, text: string) =>
    set(
      'steps',
      values.steps.map((s, i) => (i === index ? text : s)),
    );

  const save = () => {
    setSubmitted(true);
    if (!parsed) {
      const bad = firstInvalidItem(errors);
      if (bad >= 0) setExpandedKey(values.items[bad].key);
      return;
    }
    update.mutate(
      {
        id: recipe.id,
        data: {
          title: parsed.title,
          servings: parsed.servings,
          ingredients: parsed.items,
          steps: parsed.steps,
          coverImageId: coverId !== recipe.cover?.id ? coverId : undefined,
        },
      },
      {
        onSuccess: (saved) => {
          track('recipe_edited');
          queryClient.setQueryData(getGetRecipeQueryKey(saved.id), saved);
          void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
          allowClosing();
          router.back();
        },
      },
    );
  };

  return (
    <SheetFrame
      title="Edit recipe"
      footer={
        <>
          {update.error ? (
            <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
              {describeError(update.error)}
            </AppText>
          ) : submitted && !parsed ? (
            <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
              {errors.items ?? 'Fix the fields marked in red.'}
            </AppText>
          ) : null}
          <Button label="Save recipe" icon="check" onPress={save} loading={update.isPending} />
        </>
      }>
      <TextField
        label="Name"
        value={values.title}
        onChangeText={(t) => set('title', t)}
        onBlur={() => touch('title')}
        error={visible('title')}
        maxLength={200}
      />
      <TextField
        label="Makes"
        suffix="servings"
        value={values.servings}
        onChangeText={(t) => set('servings', t)}
        onBlur={() => touch('servings')}
        error={visible('servings')}
        keyboardType="decimal-pad"
      />

      {recipe.images.length > 1 ? (
        <View style={styles.section}>
          <AppText variant="label" color="textSecondary">
            Cover picture
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {recipe.images.map((img, i) => {
              const selected = img.id === coverId;
              return (
                <Pressable
                  key={img.id}
                  onPress={() => setCoverId(img.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={`Picture ${i + 1}`}
                  accessibilityState={{ selected }}
                  style={[styles.thumb, selected && styles.thumbSelected]}>
                  <Image source={photoSource(img)} style={styles.thumbImage} contentFit="cover" accessible={false} />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          Ingredients
        </AppText>
        <AppText variant="caption" color="textSecondary">
          Amounts and nutrition are for the whole recipe.
        </AppText>
        {values.items.map((item, index) => (
          <FoodRow
            key={item.key}
            item={item}
            expanded={expandedKey === item.key}
            onExpand={() => setExpandedKey(item.key)}
            onCollapse={() => setExpandedKey(null)}
            onChange={(field: ItemField, value) => updateItemAt(index, (it) => updateItem(it, field, value))}
            onBlur={(field) => {
              touch(itemErrorKey(index, field));
              if (field === 'amount') updateItemAt(index, settleAmount);
            }}
            errorFor={(field) => visible(itemErrorKey(index, field))}
            onRemove={values.items.length > 1 ? () => removeIngredient(index) : undefined}
            autoFocus={justAddedKey === item.key}
          />
        ))}
        <AddButton label="Add an ingredient" onPress={addIngredient} disabled={values.items.length >= 50} />
      </View>

      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          Steps
        </AppText>
        {values.steps.map((step, index) => (
          <View key={index} style={styles.stepRow}>
            <View style={styles.flex}>
              <TextField
                label={`Step ${index + 1}`}
                value={step}
                onChangeText={(t) => setStep(index, t)}
                error={visible(`steps.${index}`)}
                multiline
                maxLength={1000}
              />
            </View>
            <Pressable
              onPress={() =>
                set(
                  'steps',
                  values.steps.filter((_, i) => i !== index),
                )
              }
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Remove step ${index + 1}`}
              style={styles.removeStep}>
              <Icon name="remove" size={20} color="textSecondary" />
            </Pressable>
          </View>
        ))}
        <AddButton label="Add a step" onPress={() => set('steps', [...values.steps, ''])} disabled={values.steps.length >= 40} />
      </View>
    </SheetFrame>
  );
}

function AddButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.add, pressed && styles.addPressed, disabled && styles.disabled]}>
      <Icon name="add" size={18} color="accent" />
      <AppText variant="label" color="accent">
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  section: {
    gap: spacing.sm,
  },
  strip: {
    gap: spacing.sm,
  },
  thumb: {
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
  },
  thumbSelected: {
    borderColor: colors.accent,
  },
  thumbImage: {
    width: 72,
    height: 96,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  removeStep: {
    paddingTop: spacing.lg,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  addPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: 0.4,
  },
}));
