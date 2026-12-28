import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { withScreenTheme } from '@/components/screen-theme';
import { createPost } from '@/api/generated/endpoints';
import type { CreatePostInputBody } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { MealAction } from '@/components/meal-editor/meal-action';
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
import { themedStyles } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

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

type NewPost = { data: CreatePostInputBody; photo: PhotoDraft };

/** Creates the post, then uploads its photo and refreshes the board, even if the sheet has closed by then. */
function usePostDish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ data }: NewPost) => createPost(data),
    onSuccess: (post, { data, photo }) => {
      track('dish_posted', {
        has_photo: !!photo,
        has_description: !!data.description,
        has_nutrition: NUTRITION_FIELDS.some((f) => data[f] != null),
      });
      if (photo?.kind === 'picked') startPhotoUpload(post.id, post.name, photo.picked);
      void queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
      void queryClient.invalidateQueries({ queryKey: COOKS_KEY });
    },
  });
}

/** Post a dish straight to the Tavern. Only the name is required, and it isn't added to the food log. */
function PostDishScreen() {
  const themed = useStyles();
  const router = useRouter();
  const postDish = usePostDish();
  const [values, setValues] = useState(EMPTY);
  const [photo, setPhoto] = useState<PhotoDraft>(null);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [showNutrition, setShowNutrition] = useState(false);
  const allowClosing = useConfirmDiscard({ values, photo }, postDish.isPending);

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
    postDish.mutate(
      { data: { ...rest, description: description || null, mealType: mealTypeForTime(new Date()) }, photo },
      // Skipped if the sheet was closed while posting, so nobody is pulled back here.
      {
        onSuccess: () => {
          allowClosing();
          router.dismissTo({ pathname: '/tavern', params: { tab: 'you' } });
        },
      },
    );
  };

  return (
    <SheetFrame
      header={<AppText accessibilityRole="header" style={styles.title}>Post a dish</AppText>}
      footer={
        <>
          {postDish.error ? <ErrorBanner title="Couldn’t post" error={postDish.error} /> : null}
          <View style={styles.footer}>
            <AppText variant="label" style={styles.disclosure}>
              Everyone in the Tavern can see this. It isn’t added to your food log.
            </AppText>
            <MealAction label="Post to the Tavern" onPress={submit} loading={postDish.isPending} />
          </View>
        </>
      }>
      <MealPhotoField value={photo} onChange={setPhoto} disabled={postDish.isPending} />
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
        <View style={themed.nutrition}>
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
    </SheetFrame>
  );
}

const useStyles = themedStyles((colors) => ({
  nutrition: {
    padding: spacing.lg,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 32,
    gap: spacing.md,
  },
}));

const styles = StyleSheet.create({
  title: {
    fontFamily: 'RoundedBlack',
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  disclosure: {
    flex: 1,
  },
  addNutrition: {
    alignItems: 'flex-start',
  },
});

export default withScreenTheme(PostDishScreen);
