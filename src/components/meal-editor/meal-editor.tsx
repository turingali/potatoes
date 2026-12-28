import { format, isToday, isYesterday } from 'date-fns';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';

import type { Meal, SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { CookieShape } from '@/components/cookie-shape';
import { ErrorBanner } from '@/components/error-banner';
import { FoodRow } from '@/components/food-row';
import { Icon } from '@/components/icon';
import { macroA11y } from '@/components/macro-line';
import { MealPhotoField } from '@/components/meal-photo';
import { SheetFrame } from '@/components/sheet-frame';
import { SwitchRow } from '@/components/switch-row';
import { radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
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
import { defaultEatenAt, formatNumber, MEAL_TYPE_LABELS, MEAL_TYPES, type MealType } from '@/lib/meals';
import { formTotals, parseNumber } from '@/lib/nutrition';
import type { PhotoDraft } from '@/lib/photos';
import { useSession } from '@/lib/session';
import { themedStyles, useColors } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

import { CompositionBar } from './composition-bar';
import { MealAction } from './meal-action';
import { SavedMealPicker } from './saved-meal-picker';
import { useLoggedMealActions, useSavedMealActions, type SavedMealRef } from './use-meal-actions';

export type MealEditorMode =
  /** Logging a meal for `day`, or editing `meal` if given. */
  | { kind: 'log'; day: Date; meal?: Meal }
  /** Creating a saved meal, or editing `saved` if given. */
  | { kind: 'saved'; saved?: SavedMeal };

type Props = {
  mode: MealEditorMode;
  initial: MealFormValues;
  /** Set when the form was pre-filled from a saved meal. */
  fromSaved?: SavedMealRef;
};

export function MealEditor({ mode, initial, fromSaved }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const router = useRouter();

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
  const [pickedSaved, setPickedSaved] = useState<SavedMealRef | undefined>(fromSaved);
  const [addToSaved, setAddToSaved] = useState(false);
  // Off by default: edits while logging from a saved meal only change this entry unless asked.
  const [alsoUpdateSaved, setAlsoUpdateSaved] = useState(false);
  const savedPhoto = isLog ? mode.meal?.photo : undefined;
  const [photo, setPhoto] = useState<PhotoDraft>(savedPhoto ? { kind: 'saved', photo: savedPhoto } : null);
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

  const loggedMeal = useLoggedMealActions(isLog ? mode.meal : undefined);
  const savedMeal = useSavedMealActions();
  const saving = loggedMeal.saving || savedMeal.saving;
  const deleting = loggedMeal.deleting || savedMeal.deleting;
  const saveError = loggedMeal.saveError ?? savedMeal.updateError ?? savedMeal.createError;
  const deleteError = loggedMeal.deleteError ?? savedMeal.deleteError;
  const allowClosing = useConfirmDiscard({ values, photo, pinned }, saving || deleting);

  const { data: parsed, errors } = validateMealForm(values, { requireName: !isLog });
  const visible = (key: string) => (touched[key] || submitted ? errors[key] : undefined);
  const totals = formTotals(values.items);
  const calories = values.items.map((item) => Math.max(0, parseNumber(item.kcal) ?? 0));
  const min = Math.min(...calories);
  const max = Math.max(...calories);
  const totalSize = Math.min(width * 0.33, 142);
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

  const save = async () => {
    setSubmitted(true);
    if (!parsed) {
      const bad = firstInvalidItem(errors);
      if (bad >= 0) setExpandedKey(values.items[bad].key);
      return;
    }

    try {
      if (mode.kind === 'log') {
        await loggedMeal.save(mode.day, parsed, { photo, pinned, pickedSaved, alsoUpdateSaved, addToSaved });
      } else if (mode.saved) {
        await savedMeal.update(mode.saved.id, parsed);
      } else {
        await savedMeal.create(parsed);
        track('saved_meal_created', { items: parsed.items.length });
      }
      allowClosing();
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
              await (isSaved ? savedMeal : loggedMeal).remove(editing.id);
              allowClosing();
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
      {!isLog ? (
        <AppText variant="caption" color="textSecondary">
          Saved meal · log it in one tap from the Saved tab
        </AppText>
      ) : null}
    </View>
  );

  const footer = (
    <>
      {saveError || deleteError ? (
        <ErrorBanner title={deleteError ? 'Couldn’t delete' : 'Couldn’t save'} error={saveError ?? deleteError} />
      ) : null}
      <View style={styles.footerRow}>
        <View
          style={styles.flex}
          accessible
          accessibilityLabel={`Total ${totals.kcal} calories, ${macroA11y(totals)}`}>
          <AppText variant="heading" numberOfLines={1} adjustsFontSizeToFit>
            {formatNumber(totals.kcal)} kcal
          </AppText>
          <AppText variant="label" numberOfLines={1} adjustsFontSizeToFit>
            P {Math.round(totals.proteinG)}   C {Math.round(totals.carbsG)}
          </AppText>
          <AppText variant="label" numberOfLines={1} adjustsFontSizeToFit>
            F {Math.round(totals.fatG)}   Fiber {Math.round(totals.fiberG)}
          </AppText>
        </View>
        <Pressable
          onPress={addFood}
          accessibilityRole="button"
          accessibilityLabel="Add another food"
          style={({ pressed }) => [styles.addCard, pressed && styles.addCardPressed]}>
          <Icon name="add" size={16} color="text" />
          <AppText variant="label">Add</AppText>
        </Pressable>
        <MealAction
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
      <View style={styles.section}>
        {mode.kind === 'log' ? (
          <MealPhotoField
            value={photo}
            onChange={setPhoto}
            disabled={saving || deleting}
            badge={
              <MealBadge
                value={values.mealType}
                when={whenText(mode, values.mealType)}
                onChange={(mealType) => setValues((v) => ({ ...v, mealType }))}
              />
            }
          />
        ) : null}
        <View style={styles.totalRow} accessible accessibilityLabel={`Total ${totals.kcal} calories`}>
          <AppText variant="heading" style={styles.unit}>kcal</AppText>
          <AppText
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.total, { fontSize: totalSize, lineHeight: totalSize * 1.05 }]}>
            {formatNumber(totals.kcal)}
          </AppText>
        </View>
      </View>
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

      <View style={styles.section}>
        {values.items.map((item, index) => (
          <FoodRow
            key={item.key}
            item={item}
            pill={{
              width: max === min ? 100 : 70 + 30 * ((calories[index] - min) / (max - min)),
              alternate: index % 2 === 1,
            }}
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

        {values.items.length > 1 ? (
          <AppText variant="caption" color="textSecondary">
            {values.items.length} foods
            {totals.missingKcal > 0 ? ` · ${totals.missingKcal} without calories` : ''}
          </AppText>
        ) : null}
        <CompositionBar items={values.items} />

        {visible('items') ? (
          <AppText variant="caption" color="danger">
            {visible('items')}
          </AppText>
        ) : null}
      </View>

      {isLog ? (
        <SwitchRow
          label="Pin to the Tavern"
          description={
            pinned
              ? `Everyone in the Tavern sees this dish${cookName ? ` from @${cookName}` : ''}, with its photo.`
              : 'Off: only you can see this meal.'
          }
          value={pinned}
          onChange={togglePin}
        />
      ) : null}

      {isLog && pickedSaved ? (
        <SwitchRow
          label={`Also update “${pickedSaved.name}”`}
          description="Save this name and these foods to the saved meal too"
          value={alsoUpdateSaved}
          onChange={setAlsoUpdateSaved}
          accessibilityLabel={`Also update the saved meal ${pickedSaved.name}`}
        />
      ) : null}

      {isLog && !pickedSaved ? (
        <SwitchRow
          label="Add to saved meals"
          description="Log it again in one tap next time"
          value={addToSaved}
          onChange={setAddToSaved}
        />
      ) : null}

      {editing ? (
        <View style={styles.deleteRow}>
          <Button
            label={isLog ? 'Delete meal' : 'Delete saved meal'}
            variant="ghost"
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

function MealBadge({ value, when, onChange }: { value: MealType; when: string; onChange: (type: MealType) => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Meal: ${MEAL_TYPE_LABELS[value]}, ${when}`}
      accessibilityHint="Change meal type"
      onPress={() => showAlert('Meal type', when, [
        ...MEAL_TYPES.map((type) => ({ text: MEAL_TYPE_LABELS[type], onPress: () => onChange(type) })),
        { text: 'Cancel', style: 'cancel' },
      ])}>
      <CookieShape kind="burst" color="#d1460f" size={112}>
        <AppText variant="caption" style={styles.badgeLabel} numberOfLines={1} adjustsFontSizeToFit>
          {MEAL_TYPE_LABELS[value]} ▾
        </AppText>
        <AppText variant="caption" style={styles.badgeLabel} numberOfLines={2} adjustsFontSizeToFit>
          {when === 'Today · now' ? 'now' : when.replace(' · ', '\n')}
        </AppText>
      </CookieShape>
    </Pressable>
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

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  headerContent: {
    gap: spacing.sm,
  },
  titleInput: {
    // No lineHeight: on Android a TextInput with a tight line height clips the top of its text.
    fontFamily: 'RoundedBlack',
    fontSize: 28,
    letterSpacing: -0.6,
    color: colors.text,
    minHeight: 36,
    paddingVertical: 2,
    paddingHorizontal: 0,
    textAlignVertical: 'center',
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  unit: {
    paddingBottom: spacing.lg,
    paddingLeft: spacing.sm,
    width: '25%',
    fontSize: 24,
    lineHeight: 30,
  },
  total: {
    fontFamily: 'RoundedBlack',
    flex: 1,
    textAlign: 'right',
    letterSpacing: -4,
    includeFontPadding: false,
  },
  badgeLabel: {
    color: '#fff3cf',
    width: 85,
    textAlign: 'center',
  },
  section: {
    gap: 6,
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
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: radius.pill,
    borderWidth: 2.5,
    borderColor: colors.text,
  },
  addCardPressed: {
    backgroundColor: colors.accentSoft,
  },
  deleteRow: {
    alignItems: 'flex-start',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
}));
