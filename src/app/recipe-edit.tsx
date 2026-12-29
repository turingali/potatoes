import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { describeError } from '@/api/client';
import { deleteRecipePhoto, getGetRecipeQueryKey, updateRecipe, useGetRecipe } from '@/api/generated/endpoints';
import type { Recipe, RecipeInput } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FoodRow } from '@/components/food-row';
import { MealPhotoField, photoSource } from '@/components/meal-photo';
import { SheetFrame } from '@/components/sheet-frame';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { TextField } from '@/components/text-field';
import { RoundButton } from '@/components/round-button';
import { AddButton } from '@/components/add-button';
import { border, radius, size, spacing } from '@/constants/theme';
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
import { useRouter } from '@/lib/navigation';
import { uploadRecipePhoto, type PhotoDraft } from '@/lib/photos';
import { RECIPES_KEY } from '@/lib/query-client';
import { themedStyles } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

/**
 * Edit a recipe: name, servings, ingredients, steps and picture. ?id=, and ?check=1 right after
 * it was made from what someone wrote, so they can fix anything we got wrong.
 */
export default function RecipeEditScreen() {
  const { id, check } = useLocalSearchParams<{ id: string; check?: string }>();
  const title = check ? 'Check it' : 'Edit recipe';
  const query = useGetRecipe(id);
  if (query.isPending) return <LoadingSheet title={title} />;
  if (query.isError) {
    return <ErrorSheet title={title} message={describeError(query.error)} retry={query.refetch} />;
  }
  return <RecipeEditor key={query.data.id} recipe={query.data} title={title} checking={!!check} />;
}

type Changes = { data: RecipeInput; photo: PhotoDraft };

/** Saves the recipe, then its photo if that changed. Saving again after a failed photo is safe. */
function useSaveRecipe(recipe: Recipe) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ data, photo }: Changes) => {
      const saved = await updateRecipe(recipe.id, data);
      if (photo?.kind === 'picked') return uploadRecipePhoto(recipe.id, photo.picked);
      if (recipe.written && recipe.cover && !photo) return deleteRecipePhoto(recipe.id);
      return saved;
    },
    onSuccess: (saved) => {
      track('recipe_edited');
      queryClient.setQueryData(getGetRecipeQueryKey(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
    },
  });
}

function RecipeEditor({ recipe, title, checking }: { recipe: Recipe; title: string; checking: boolean }) {
  const styles = useStyles();
  const router = useRouter();
  const update = useSaveRecipe(recipe);

  const [values, setValues] = useState<RecipeFormValues>(() => ({
    title: recipe.title,
    servings: String(recipe.servings),
    items: recipeToItems(recipe),
    steps: recipe.steps,
  }));
  const [coverId, setCoverId] = useState(recipe.cover?.id);
  const [photo, setPhoto] = useState<PhotoDraft>(
    recipe.written && recipe.cover ? { kind: 'saved', photo: recipe.cover } : null,
  );
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const allowClosing = useConfirmDiscard({ values, coverId, photo }, update.isPending);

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
        photo,
        data: {
          title: parsed.title,
          servings: parsed.servings,
          ingredients: parsed.items,
          steps: parsed.steps,
          coverImageId: coverId !== recipe.cover?.id ? coverId : undefined,
        },
      },
      {
        onSuccess: () => {
          allowClosing();
          if (checking) router.replace({ pathname: '/recipe/[id]', params: { id: recipe.id, saved: '1' } });
          else router.back();
        },
      },
    );
  };

  return (
    <SheetFrame
      title={title}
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
      {recipe.written ? <MealPhotoField value={photo} onChange={setPhoto} disabled={update.isPending} /> : null}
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

      {!recipe.written && recipe.images.length > 1 ? (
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

      <View style={styles.cards}>
        <View>
          <AppText variant="heading" accessibilityRole="header">
            Ingredients
          </AppText>
          <AppText variant="caption" color="textSecondary">
            Amounts and nutrition are for the whole recipe.
            {values.items.some((it) => it.guessed) ? ' We guessed the ones that say “about”.' : ''}
          </AppText>
        </View>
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
            blankAmount="to taste"
            autoFocus={justAddedKey === item.key}
          />
        ))}
        <AddButton label="Add an ingredient" onPress={addIngredient} disabled={values.items.length >= 50} />
      </View>

      <View style={styles.cards}>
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
            <View style={styles.removeStep}>
              <RoundButton
                icon="trash"
                label={`Remove step ${index + 1}`}
                onPress={() =>
                  set(
                    'steps',
                    values.steps.filter((_, i) => i !== index),
                  )
                }
              />
            </View>
          </View>
        ))}
        <AddButton label="Add a step" onPress={() => set('steps', [...values.steps, ''])} disabled={values.steps.length >= 40} />
      </View>
    </SheetFrame>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  section: {
    gap: spacing.sm,
  },
  cards: {
    gap: spacing.md,
  },
  strip: {
    gap: spacing.sm,
  },
  thumb: {
    borderRadius: radius.md,
    borderWidth: border.picked,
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
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  removeStep: {
    marginBottom: (size.control - size.compact) / 2,
  },
}));
