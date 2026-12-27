import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { useCreatePost } from '@/api/generated/endpoints';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { MealPhotoField } from '@/components/meal-photo';
import { NUTRITION_FIELDS, NutritionFields } from '@/components/nutrition-fields';
import { SheetFrame } from '@/components/sheet-frame';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { mealTypeForTime } from '@/lib/meals';
import { nutrientSchema } from '@/lib/nutrition';
import { startPhotoUpload } from '@/lib/photo-uploads';
import type { PhotoDraft } from '@/lib/photos';
import { COOKS_KEY, TAVERN_KEY } from '@/lib/query-client';

const postSchema = z.object({
  name: z.string().trim().min(1, 'Give your dish a name').max(200, 'Keep it under 200 characters'),
  description: z.string().trim().max(500, 'Keep it under 500 characters'),
  kcal: nutrientSchema('kcal'),
  proteinG: nutrientSchema('proteinG'),
  carbsG: nutrientSchema('carbsG'),
  fatG: nutrientSchema('fatG'),
  fiberG: nutrientSchema('fiberG'),
});
type Field = keyof typeof postSchema.shape;

const EMPTY: Record<Field, string> = {
  name: '',
  description: '',
  kcal: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  fiberG: '',
};
const ALL_TOUCHED = Object.fromEntries(Object.keys(EMPTY).map((field) => [field, true]));

/** Post a dish straight to the Tavern. Only the name is required, and it isn't added to the food log. */
export default function PostDishScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const createPost = useCreatePost();
  const [values, setValues] = useState(EMPTY);
  const [photo, setPhoto] = useState<PhotoDraft>(null);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [showNutrition, setShowNutrition] = useState(false);

  const result = postSchema.safeParse(values);
  const errorFor = (field: Field) =>
    touched[field] ? result.error?.issues.find((i) => i.path[0] === field)?.message : undefined;
  const set = (field: Field, value: string) => setValues((v) => ({ ...v, [field]: value }));
  const touch = (field: Field) => setTouched((t) => ({ ...t, [field]: true }));

  const submit = () => {
    if (!result.success) {
      setTouched(ALL_TOUCHED);
      return;
    }
    const { description, ...rest } = result.data;
    createPost.mutate(
      { data: { ...rest, description: description || null, mealType: mealTypeForTime(new Date()) } },
      {
        onSuccess: (post) => {
          track('dish_posted', {
            has_photo: !!photo,
            has_description: !!description,
            has_nutrition: NUTRITION_FIELDS.some((f) => rest[f] != null),
          });
          if (photo?.kind === 'picked') startPhotoUpload(post.id, post.name, photo.picked);
          void queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
          void queryClient.invalidateQueries({ queryKey: COOKS_KEY });
          router.dismissTo({ pathname: '/tavern', params: { tab: 'you' } });
        },
      },
    );
  };

  return (
    <SheetFrame
      title="Post a dish"
      footer={
        <>
          {createPost.error ? <ErrorBanner title="Couldn’t post" error={createPost.error} /> : null}
          <Button label="Post to the Tavern" onPress={submit} loading={createPost.isPending} />
        </>
      }>
      <MealPhotoField value={photo} onChange={setPhoto} disabled={createPost.isPending} />
      <TextField
        label="Name"
        value={values.name}
        onChangeText={(t) => set('name', t)}
        onBlur={() => touch('name')}
        error={errorFor('name')}
        placeholder="e.g. Paneer bowl"
        autoCapitalize="sentences"
        maxLength={200}
        returnKeyType="done"
      />
      <TextField
        label="Description (optional)"
        value={values.description}
        onChangeText={(t) => set('description', t)}
        onBlur={() => touch('description')}
        error={errorFor('description')}
        placeholder="What makes it good?"
        autoCapitalize="sentences"
        multiline
        maxLength={500}
      />
      {showNutrition ? (
        <View style={styles.nutrition}>
          <AppText variant="label" color="textSecondary">
            Nutrition (optional)
          </AppText>
          <NutritionFields values={values} onChange={set} onBlur={touch} errorFor={errorFor} />
        </View>
      ) : (
        <View style={styles.addNutrition}>
          <Button
            label="Add nutrition (optional)"
            icon="add"
            variant="secondary"
            compact
            onPress={() => setShowNutrition(true)}
          />
        </View>
      )}
      <AppText variant="caption" color="textSecondary">
        Everyone in the Tavern can see this. It isn’t added to your food log.
      </AppText>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  nutrition: {
    gap: spacing.md,
  },
  addNutrition: {
    alignItems: 'flex-start',
  },
});
