import { useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import { describeError } from '@/api/client';
import {
  getGetMealQueryKey,
  getGetSavedMealQueryKey,
  getListSavedMealsQueryKey,
  useCreateMeal,
  useCreateSavedMeal,
  useDeleteMeal,
  useDeleteSavedMeal,
  shareMeal,
  useListSavedMeals,
  useUpdateMeal,
  useUpdateSavedMeal,
} from '@/api/generated/endpoints';
import type { ListSavedMealsOutputBody, Meal, SavedMeal } from '@/api/generated/model';
import { colors, radius, spacing, typography } from '@/constants/theme';
import {
  defaultMealName,
  firstInvalidItem,
  itemErrorKey,
  newItem,
  savedMealToForm,
  settleAmount,
  updateItem,
  validateMealForm,
  type ItemField,
  type ItemFormValues,
  type MealFormValues,
} from '@/lib/meal-form';
import { track } from '@/lib/analytics';
import { defaultEatenAt, formatNumber, MEAL_TYPE_LABELS, MEAL_TYPES, type MealType } from '@/lib/meals';
import { formTotals, parseNumber } from '@/lib/nutrition';
import { startPhotoUpload } from '@/lib/photo-uploads';
import { removeMealPhoto, type PhotoDraft } from '@/lib/photos';
import { COOKS_KEY, MEALS_LIST_KEY, SAVED_MEALS_LIST_KEY, TAVERN_KEY } from '@/lib/query-client';
import { useSession } from '@/lib/session';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip } from './chip';
import { showAlert } from './dialog';
import { Dropdown } from './dropdown';
import { FoodRow } from './food-row';
import { Icon } from './icon';
import { MacroLine } from './macro-line';
import { MealPhotoField } from './meal-photo';
import { SheetFrame } from './sheet-frame';

export type MealEditorMode =
  /** Logging a meal for `day`, or editing `meal` if given. */
  | { kind: 'log'; day: Date; meal?: Meal }
  /** Creating a saved meal, or editing `saved` if given. */
  | { kind: 'saved'; saved?: SavedMeal };

type Props = {
  mode: MealEditorMode;
  initial: MealFormValues;
  /** Set when the form was pre-filled from a saved meal. */
  fromSaved?: { id: string; name: string };
};

export function MealEditor({ mode, initial, fromSaved }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const isLog = mode.kind === 'log';
  const editing = isLog ? mode.meal : mode.saved;
  const isNewLog = isLog && !mode.meal;

  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  // Fresh forms open their first food; existing meals start collapsed unless there's just one food.
  const [expandedKey, setExpandedKey] = useState<string | null>(
    !editing && !fromSaved
      ? initial.items[0].key
      : initial.items.length === 1
        ? initial.items[0].key
        : null,
  );
  // Only "Add another food" focuses a field; opening the sheet leaves the keyboard closed.
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  // The saved meal this log started from, if any.
  const [pickedSaved, setPickedSaved] = useState<{ id: string; name: string } | undefined>(fromSaved);
  const [addToSaved, setAddToSaved] = useState(false);
  // Off by default: edits while logging from a saved meal only change this entry unless asked.
  const [alsoUpdateSaved, setAlsoUpdateSaved] = useState(false);
  const savedPhoto = isLog ? mode.meal?.photo : undefined;
  const [photo, setPhoto] = useState<PhotoDraft>(savedPhoto ? { kind: 'saved', photo: savedPhoto } : null);
  const [photoSaving, setPhotoSaving] = useState(false);
  const { state: session } = useSession();
  const cookName = session.status === 'signedIn' ? session.user.username : null;
  const wasPinned = isLog && !!mode.meal?.sharedAt;
  const [pinned, setPinned] = useState(wasPinned);

  const togglePin = (on: boolean) => {
    if (on && !cookName) {
      showAlert('Pick a cook name first', 'It’s how you appear in the Tavern. Your real name and email stay private.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Choose cook name', onPress: () => router.push('/cook-name') },
      ]);
      return;
    }
    setPinned(on);
  };

  const createMeal = useCreateMeal();
  const updateMeal = useUpdateMeal();
  const deleteMeal = useDeleteMeal();
  const createSaved = useCreateSavedMeal();
  const updateSaved = useUpdateSavedMeal();
  const deleteSaved = useDeleteSavedMeal();

  const saving =
    createMeal.isPending ||
    updateMeal.isPending ||
    createSaved.isPending ||
    updateSaved.isPending ||
    photoSaving;
  const deleting = deleteMeal.isPending || deleteSaved.isPending;
  const saveError = createMeal.error ?? updateMeal.error ?? updateSaved.error ?? (!isLog ? createSaved.error : null);
  const deleteError = deleteMeal.error ?? deleteSaved.error;

  const { data: parsed, errors } = validateMealForm(values, { requireName: !isLog });
  const visible = (key: string) => (touched[key] || submitted ? errors[key] : undefined);
  const totals = formTotals(values.items);
  const autoName = defaultMealName(values.items);

  // ---- Updates ----

  const updateItemAt = (index: number, update: (item: ItemFormValues) => ItemFormValues) =>
    setValues((v) => ({ ...v, items: v.items.map((it, i) => (i === index ? update(it) : it)) }));

  const setItemField = (index: number, field: ItemField, value: string) =>
    updateItemAt(index, (it) => updateItem(it, field, value));

  const touch = (key: string) => setTouched((t) => (t[key] ? t : { ...t, [key]: true }));

  const blurItemField = (index: number, field: ItemField) => {
    touch(itemErrorKey(index, field));
    if (field === 'amount') updateItemAt(index, settleAmount);
  };

  const addFood = () => {
    const item = newItem();
    setValues((v) => ({ ...v, items: [...v.items, item] }));
    setExpandedKey(item.key);
    setJustAddedKey(item.key);
  };

  const removeFood = (index: number) => {
    setValues((v) => ({ ...v, items: v.items.filter((_, i) => i !== index) }));
    // Error/touched keys are index-based; reset so they don't land on the wrong food.
    setTouched({});
  };

  const applySavedMeal = (saved: SavedMeal) => {
    setValues(savedMealToForm(saved, values.mealType));
    setPickedSaved({ id: saved.id, name: saved.name });
    setAlsoUpdateSaved(false);
    setExpandedKey(null);
    setJustAddedKey(null);
    setTouched({});
    setSubmitted(false);
  };

  // ---- Save / delete ----

  /** Put an updated saved meal into the cache right away, so the Saved tab never shows the old name. */
  const showSavedMealNow = (updated: SavedMeal) => {
    queryClient.setQueryData(getGetSavedMealQueryKey(updated.id), updated);
    queryClient.setQueryData<ListSavedMealsOutputBody>(getListSavedMealsQueryKey(), (old) =>
      old ? { ...old, savedMeals: old.savedMeals.map((m) => (m.id === updated.id ? updated : m)) } : old,
    );
  };

  const save = async () => {
    setSubmitted(true);
    if (!parsed) {
      const bad = firstInvalidItem(errors);
      if (bad >= 0) setExpandedKey(values.items[bad].key);
      return;
    }

    try {
      if (mode.kind === 'log') {
        const eatenAt = mode.meal
          ? mode.meal.eatenAt
          : defaultEatenAt(mode.day, parsed.mealType).toISOString();
        const data = { ...parsed, eatenAt, note: mode.meal?.note ?? null };
        let saved = mode.meal
          ? await updateMeal.mutateAsync({ id: mode.meal.id, data })
          : await createMeal.mutateAsync({ data });

        // A new photo uploads after the sheet closes; Today shows it right away from the phone.
        if (photo?.kind === 'picked') {
          startPhotoUpload(saved.id, saved.name, photo.picked);
        } else if (!photo && savedPhoto) {
          // Removing is quick (no file to send); the meal is saved either way.
          setPhotoSaving(true);
          try {
            saved = await removeMealPhoto(saved.id);
          } catch (e) {
            showAlert('Meal saved', `The photo couldn’t be removed: ${describeError(e)} Open the meal to try again.`);
          } finally {
            setPhotoSaving(false);
          }
        }
        if (!mode.meal) {
          track('meal_logged', {
            meal_type: parsed.mealType,
            items: parsed.items.length,
            has_photo: photo?.kind === 'picked',
            pinned,
            from_saved: !!pickedSaved,
          });
        }
        if (pinned !== wasPinned || (pinned && !mode.meal)) {
          try {
            saved = await shareMeal(saved.id, { shared: pinned });
            if (pinned !== wasPinned) track('meal_pinned', { pinned });
          } catch (e) {
            showAlert('Meal saved', `It couldn’t be ${pinned ? 'pinned to' : 'taken off'} the Tavern: ${describeError(e)}`);
          }
        }
        queryClient.setQueryData(getGetMealQueryKey(saved.id), saved);
        queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
        if (pinned || wasPinned) {
          queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
          queryClient.invalidateQueries({ queryKey: COOKS_KEY });
        }

        if (pickedSaved && alsoUpdateSaved) {
          try {
            const updated = await updateSaved.mutateAsync({
              id: pickedSaved.id,
              data: { name: parsed.name, items: parsed.items },
            });
            showSavedMealNow(updated);
            queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
          } catch (e) {
            showAlert(
              'Meal logged',
              `“${pickedSaved.name}” couldn’t be updated: ${describeError(e)} You can edit it from the Saved tab.`,
            );
          }
        } else if (addToSaved) {
          try {
            await createSaved.mutateAsync({ data: { name: parsed.name, items: parsed.items } });
            queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
          } catch (e) {
            showAlert(
              'Meal logged',
              `It couldn’t be added to your saved meals: ${describeError(e)} You can add it from the Saved tab.`,
            );
          }
        }
      } else {
        const data = { name: parsed.name, items: parsed.items };
        if (mode.saved) {
          const updated = await updateSaved.mutateAsync({ id: mode.saved.id, data });
          showSavedMealNow(updated);
        } else {
          await createSaved.mutateAsync({ data });
          track('saved_meal_created', { items: data.items.length });
        }
        queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
      }
      router.back();
    } catch {
      // The failed mutation's error is shown in the footer.
    }
  };

  const confirmDelete = () => {
    if (!editing) return;
    const isSaved = mode.kind === 'saved';
    showAlert(
      `Delete "${editing.name}"?`,
      isSaved
        ? 'It’s removed from your saved meals. Meals you already logged stay in your history.'
        : 'This removes it from your log. You can’t undo this.',
      [
        { text: isSaved ? 'Keep saved meal' : 'Keep meal', style: 'cancel' },
        {
          text: isSaved ? 'Delete saved meal' : 'Delete meal',
          style: 'destructive',
          onPress: async () => {
            try {
              if (isSaved) {
                await deleteSaved.mutateAsync({ id: editing.id });
                queryClient.removeQueries({ queryKey: getGetSavedMealQueryKey(editing.id) });
                queryClient.invalidateQueries({ queryKey: SAVED_MEALS_LIST_KEY });
              } else {
                await deleteMeal.mutateAsync({ id: editing.id });
                track('meal_deleted');
                queryClient.removeQueries({ queryKey: getGetMealQueryKey(editing.id) });
                queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
                if (wasPinned) {
                  queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
                  queryClient.invalidateQueries({ queryKey: COOKS_KEY });
                }
              }
              router.back();
            } catch {
              // Shown in the footer.
            }
          },
        },
      ],
    );
  };

  // ---- Render ----

  const header = (
    <View style={styles.headerContent}>
      <TextInput
        value={values.name}
        onChangeText={(t) => setValues((v) => ({ ...v, name: t }))}
        onBlur={() => touch('name')}
        placeholder={isLog ? autoName || 'New meal' : 'Name this meal'}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={isLog ? 'Meal name, optional' : 'Saved meal name'}
        accessibilityHint={isLog ? 'Leave blank to name it after its foods' : undefined}
        autoCapitalize="sentences"
        maxLength={200}
        returnKeyType="done"
        style={styles.titleInput}
      />
      {visible('name') ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {visible('name')}
        </AppText>
      ) : null}
      <View style={styles.metaRow}>
        {mode.kind === 'log' ? (
          <>
            <Dropdown<MealType>
              value={values.mealType}
              options={MEAL_TYPES.map((t) => ({ value: t, label: MEAL_TYPE_LABELS[t] }))}
              onChange={(t) => setValues((v) => ({ ...v, mealType: t }))}
              accessibilityLabel="Meal"
            />
            <AppText variant="caption" color="textSecondary">
              {whenText(mode, values.mealType)}
            </AppText>
          </>
        ) : (
          <AppText variant="caption" color="textSecondary">
            Saved meal · log it in one tap from the Saved tab
          </AppText>
        )}
      </View>
    </View>
  );

  const footer = (
    <>
      {saveError || deleteError ? (
        <View style={styles.errorBanner} accessibilityLiveRegion="polite">
          <AppText variant="label" color="danger">
            {deleteError ? 'Couldn’t delete' : 'Couldn’t save'}
          </AppText>
          <AppText variant="caption" color="danger">
            {describeError(saveError ?? deleteError)}
          </AppText>
        </View>
      ) : null}
      <View style={styles.footerRow}>
        <View
          style={styles.flex}
          accessible
          accessibilityLabel={`Total ${totals.kcal} calories, protein ${Math.round(totals.proteinG)} grams, carbs ${Math.round(totals.carbsG)} grams, fat ${Math.round(totals.fatG)} grams, fiber ${Math.round(totals.fiberG)} grams`}>
          <AppText variant="heading" tabular>
            {formatNumber(totals.kcal)} kcal
          </AppText>
          <MacroLine grams={totals} />
        </View>
        <Button
          label={saveLabel(mode)}
          onPress={save}
          loading={saving}
          disabled={deleting}
        />
      </View>
    </>
  );

  return (
    <SheetFrame header={header} footer={footer}>
      {isNewLog && !pickedSaved ? <SavedMealPicker onPick={applySavedMeal} /> : null}

      {pickedSaved ? (
        <View style={styles.notice}>
          <Icon name="bookmark" size={14} color="accentPressed" />
          <AppText variant="caption" color="accentPressed" style={styles.flex}>
            {alsoUpdateSaved
              ? `From “${pickedSaved.name}”. Saving also updates the saved meal.`
              : `From “${pickedSaved.name}”. Changes here only affect this entry.`}
          </AppText>
        </View>
      ) : null}

      {isLog ? <MealPhotoField value={photo} onChange={setPhoto} disabled={saving || deleting} /> : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <AppText variant="heading" accessibilityRole="header">
            Made of
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {values.items.length} {values.items.length === 1 ? 'food' : 'foods'}
            {totals.missingKcal > 0 && values.items.length > 1
              ? ` · ${totals.missingKcal} without calories`
              : ''}
          </AppText>
        </View>

        <CompositionBar items={values.items} />

        {values.items.map((item, index) => (
          <FoodRow
            key={item.key}
            item={item}
            swatch={values.items.length > 1 ? swatchFor(index) : undefined}
            expanded={expandedKey === item.key}
            onExpand={() => setExpandedKey(item.key)}
            onCollapse={() => setExpandedKey(null)}
            onChange={(field, value) => setItemField(index, field, value)}
            onBlur={(field) => blurItemField(index, field)}
            errorFor={(field) => visible(itemErrorKey(index, field))}
            onRemove={values.items.length > 1 ? () => removeFood(index) : undefined}
            autoFocus={justAddedKey === item.key}
          />
        ))}

        <Pressable
          onPress={addFood}
          accessibilityRole="button"
          accessibilityLabel="Add another food"
          style={({ pressed }) => [styles.addCard, pressed && styles.addCardPressed]}>
          <Icon name="add" size={18} color="accent" />
          <AppText variant="label" color="accent">
            Add another food
          </AppText>
        </Pressable>

        {visible('items') ? (
          <AppText variant="caption" color="danger">
            {visible('items')}
          </AppText>
        ) : null}
      </View>

      {isLog ? (
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <AppText variant="label">Pin to the Tavern</AppText>
            <AppText variant="caption" color="textSecondary">
              {pinned
                ? `Everyone in the Tavern sees this dish${cookName ? ` from @${cookName}` : ''}, with its photo.`
                : 'Off: only you can see this meal.'}
            </AppText>
          </View>
          <Switch
            value={pinned}
            onValueChange={togglePin}
            accessibilityLabel="Pin to the Tavern"
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.border}
          />
        </View>
      ) : null}

      {isLog && pickedSaved ? (
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <AppText variant="label">Also update “{pickedSaved.name}”</AppText>
            <AppText variant="caption" color="textSecondary">
              Save this name and these foods to the saved meal too
            </AppText>
          </View>
          <Switch
            value={alsoUpdateSaved}
            onValueChange={setAlsoUpdateSaved}
            accessibilityLabel={`Also update the saved meal ${pickedSaved.name}`}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.border}
          />
        </View>
      ) : null}

      {isLog && !pickedSaved ? (
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <AppText variant="label">Add to saved meals</AppText>
            <AppText variant="caption" color="textSecondary">
              Log it again in one tap next time
            </AppText>
          </View>
          <Switch
            value={addToSaved}
            onValueChange={setAddToSaved}
            accessibilityLabel="Add to saved meals"
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.border}
          />
        </View>
      ) : null}

      {editing ? (
        <View style={styles.deleteRow}>
          <Button
            label={isLog ? 'Delete meal' : 'Delete saved meal'}
            variant="danger"
            icon="trash"
            compact
            onPress={confirmDelete}
            loading={deleting}
            disabled={saving}
          />
        </View>
      ) : null}
    </SheetFrame>
  );
}

function saveLabel(mode: MealEditorMode) {
  if (mode.kind === 'log') return mode.meal ? 'Save changes' : 'Save meal';
  return mode.saved ? 'Save changes' : 'Create saved meal';
}

function whenText(mode: Extract<MealEditorMode, { kind: 'log' }>, mealType: MealType) {
  if (!mode.meal && isToday(mode.day)) return 'Today · now';
  const at = mode.meal ? new Date(mode.meal.eatenAt) : defaultEatenAt(mode.day, mealType);
  const day = isToday(at) ? 'Today' : isYesterday(at) ? 'Yesterday' : format(at, 'EEE d MMM');
  return `${day} · ${format(at, 'h:mm a')}`;
}

/** Each food's colour in the "Made of" bar — shades of the accent, distinct from macro colours. */
const SWATCHES = ['#3F7432', '#E3A932', '#8A5A2E', '#9CC07A', '#5A3A1D', '#D9784A'];
const swatchFor = (index: number) => SWATCHES[index % SWATCHES.length];

/**
 * How the meal's calories split across its foods, e.g. Oats 52% · Milk 30% · Whey 18%.
 * Shown once two or more foods have calories.
 */
function CompositionBar({ items }: { items: ItemFormValues[] }) {
  const kcal = items.map((it) => Math.max(parseNumber(it.kcal) ?? 0, 0));
  const total = kcal.reduce((a, b) => a + b, 0);
  if (total === 0 || kcal.filter((k) => k > 0).length < 2) return null;

  const parts = items
    .map((it, i) => ({ name: it.name.trim() || 'Unnamed', kcal: kcal[i], color: swatchFor(i) }))
    .filter((p) => p.kcal > 0);

  return (
    <View
      style={styles.composition}
      accessible
      accessibilityLabel={`Calories by food: ${parts.map((p) => `${p.name} ${Math.round((p.kcal / total) * 100)} percent`).join(', ')}`}>
      <View style={styles.compositionBar}>
        {parts.map((p) => (
          <View key={p.name + p.color} style={{ flex: p.kcal, backgroundColor: p.color }} />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View key={p.name + p.color} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: p.color }]} />
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {p.name}
            </AppText>
            <AppText variant="caption" tabular>
              {Math.round((p.kcal / total) * 100)}%
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Saved meals as quick-fill chips. Hidden when there are none. */
function SavedMealPicker({ onPick }: { onPick: (saved: SavedMeal) => void }) {
  const query = useListSavedMeals();
  const saved = query.data?.savedMeals ?? [];
  if (saved.length === 0) return null;

  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary">
        From saved meals
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.chipsRow}>
        {saved.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            accessibilityLabel={`Use saved meal ${s.name}, ${s.items.length} ${s.items.length === 1 ? 'food' : 'foods'}`}
            onPress={() => onPick(s)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  headerContent: {
    gap: spacing.sm,
  },
  titleInput: {
    // No lineHeight: on Android a TextInput with a tight line height clips the top of its text.
    fontFamily: typography.title.fontFamily,
    fontSize: 24,
    letterSpacing: typography.title.letterSpacing,
    color: colors.text,
    minHeight: 36,
    paddingVertical: 2,
    paddingHorizontal: 0,
    textAlignVertical: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  addCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 52,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
  },
  addCardPressed: {
    backgroundColor: colors.accentSoft,
  },
  composition: {
    gap: spacing.sm,
  },
  compositionBar: {
    flexDirection: 'row',
    height: 10,
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
  },
  deleteRow: {
    alignItems: 'flex-start',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  errorBanner: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
});
