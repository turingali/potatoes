import { format, isToday, isYesterday } from 'date-fns';
import { useEffect, useState } from 'react';
import { BackHandler, Keyboard, TextInput, useWindowDimensions, View } from 'react-native';

import type { Item, Meal, SavedMeal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { Dropdown } from '@/components/dropdown';
import { ErrorBanner } from '@/components/error-banner';
import { HandButton } from '@/components/hand-button';
import { macroA11y, MacroLine } from '@/components/macro-line';
import { usePhotoPicker } from '@/components/meal-photo';
import { SheetFrame } from '@/components/sheet-frame';
import { fonts, size, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import {
  defaultMealName,
  firstInvalidItem,
  itemToForm,
  newItem,
  savedMealToForm,
  settleAmount,
  validateMealForm,
  type ItemFormValues,
  type MealFormValues,
} from '@/lib/meal-form';
import { defaultEatenAt, MEAL_TYPE_LABELS, MEAL_TYPES, type MealType } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { formTotals } from '@/lib/nutrition';
import type { PhotoDraft } from '@/lib/photos';
import { keepSavedMealPhoto, savedMealPhoto } from '@/lib/saved-meal-photos';
import { useSession } from '@/lib/session';
import { themedStyles, useColors } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';

import { CountUp } from './count-up';
import { FoodFinder } from './food-finder';
import { FoodList } from './food-list';
import { NumberSheet } from './number-sheet';
import { PhotoFrame } from './photo-frame';
import { Sticker } from './sticker';
import { useLoggedMealActions, useSavedMealActions, type SavedMealRef } from './use-meal-actions';
import { useStep } from './use-step';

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

/** Naming a food, typing its numbers, or looking at the whole meal. */
type Step = 'name' | 'numbers' | 'plate';

/** Asks one thing at a time: what the food is, then its numbers. Then shows the meal to save. */
export function MealEditor({ mode, initial, fromSaved }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();

  const narrow = useWindowDimensions().width < 360;

  const isLog = mode.kind === 'log';
  const editing = isLog ? mode.meal : mode.saved;
  const isNewLog = isLog && !mode.meal;

  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const { step, setStep, isSecondTap } = useStep<Step>(initial.items.length > 0 ? 'plate' : 'name');
  /** The food being named or numbered. It joins the meal on Done. */
  const [draft, setDraft] = useState(newItem);
  /** Which food in the meal `draft` is, or null for a new one. */
  const [draftIndex, setDraftIndex] = useState<number | null>(null);
  // Opening the sheet leaves the keyboard closed, so foods from before are in view.
  const [focusName, setFocusName] = useState(false);
  // The saved meal this log started from, if any.
  const [pickedSaved, setPickedSaved] = useState<SavedMealRef | undefined>(fromSaved);
  /** What the saved meal says, to know when this entry differs from it. */
  const [savedAs, setSavedAs] = useState(() => contentOf(initial));
  const [addToSaved, setAddToSaved] = useState(false);
  // Off by default: edits while logging from a saved meal only change this entry unless asked.
  const [alsoUpdateSaved, setAlsoUpdateSaved] = useState(false);
  const [photo, setPhoto] = useState<PhotoDraft>(() => {
    if (isLog && mode.meal?.photo) return { kind: 'saved', photo: mode.meal.photo };
    return isNewLog && fromSaved ? photoFrom(fromSaved.id) : null;
  });
  /** A photo added while logging a saved meal stays with it, even if this entry isn't saved. */
  const changePhoto = (next: PhotoDraft) => {
    setPhoto(next);
    if (pickedSaved) keepSavedMealPhoto(pickedSaved.id, next?.kind === 'picked' ? next.picked : null);
  };
  const photoPicker = usePhotoPicker(changePhoto);
  const [photoTurned, setPhotoTurned] = useState(false);
  /** Foods added since the page opened, newest last. */
  const [added, setAdded] = useState<string[]>([]);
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
  const busy = saving || deleting;
  const saveError = loggedMeal.saveError ?? savedMeal.updateError ?? savedMeal.createError;
  const deleteError = loggedMeal.deleteError ?? savedMeal.deleteError;
  const unfinished =
    draftIndex != null ? draft !== values.items[draftIndex] && draft : draft.name.trim() !== '' && draft;
  const allowClosing = useConfirmDiscard(
    // A saved meal keeps its photo either way, so going back doesn't lose it.
    { values, photo: pickedSaved ? null : photo, pinned, unfinished },
    busy,
  );

  const { data: parsed, errors } = validateMealForm(values, { requireName: !isLog });
  const visible = (key: string) => (submitted ? errors[key] : undefined);
  const totals = formTotals(values.items);
  const autoName = defaultMealName(values.items);
  /** The total when the page was last in view, to count up from. */
  const [lastTotal, setLastTotal] = useState(totals.kcal);
  const differsFromSaved = !!pickedSaved && contentOf(values) !== savedAs;

  // ---- Steps ----

  const showPlate = () => {
    setDraft(newItem());
    setDraftIndex(null);
    setStep('plate');
  };

  const startFood = (focus: boolean) => {
    setLastTotal(totals.kcal);
    setDraft(newItem());
    setDraftIndex(null);
    setFocusName(focus);
    setStep('name');
  };

  const openFood = (index: number) => {
    setDraft(values.items[index]);
    setDraftIndex(index);
    setStep('numbers');
  };

  const rename = () => {
    setFocusName(true);
    setStep('name');
  };

  const nameDone = () => {
    if (isSecondTap() || !draft.name.trim()) return;
    Keyboard.dismiss();
    setDraft({ ...draft, name: draft.name.trim() });
    setStep('numbers');
  };

  const putFood = (food: ItemFormValues) => {
    setValues((v) => ({
      ...v,
      items: draftIndex == null ? [...v.items, food] : v.items.map((it, i) => (i === draftIndex ? food : it)),
    }));
    if (draftIndex == null) setAdded([...added, food.key]);
    Keyboard.dismiss();
    showPlate();
  };

  const removeFood = () => {
    const items = values.items.filter((_, i) => i !== draftIndex);
    setValues({ ...values, items });
    if (items.length > 0) showPlate();
    else startFood(false);
  };

  /** One step back. False when there's none, so the page itself closes. */
  const stepBack = () => {
    if (step === 'numbers') {
      // Going back keeps what was changed, unless it's a number that can't be saved.
      const valid = validateMealForm({ ...values, name: '', items: [draft] }).data;
      if (draftIndex == null) rename();
      else if (valid) putFood(settleAmount(draft));
      else showPlate();
      return true;
    }
    if (step === 'name' && draftIndex != null) {
      if (!draft.name.trim()) setDraft({ ...draft, name: values.items[draftIndex].name });
      setStep('numbers');
      return true;
    }
    if (step === 'name' && values.items.length > 0) {
      showPlate();
      return true;
    }
    return false;
  };

  // Android's back button goes one step back first.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', stepBack);
    return () => subscription.remove();
  });

  const applySavedMeal = (saved: SavedMeal) => {
    const form = savedMealToForm(saved, values.mealType);
    setValues(form);
    setSavedAs(contentOf(form));
    setLastTotal(formTotals(form.items).kcal);
    setPickedSaved({ id: saved.id, name: saved.name });
    setAlsoUpdateSaved(false);
    if (!photo) setPhoto(photoFrom(saved.id));
    setSubmitted(false);
    Keyboard.dismiss();
    showPlate();
  };

  // ---- Save / delete ----

  const save = async () => {
    if (isSecondTap()) return;
    setSubmitted(true);
    if (!parsed) {
      const bad = firstInvalidItem(errors);
      if (bad >= 0) openFood(bad);
      return;
    }

    try {
      if (mode.kind === 'log') {
        await loggedMeal.save(mode.day, parsed, {
          photo,
          pinned,
          pickedSaved,
          alsoUpdateSaved: alsoUpdateSaved && differsFromSaved,
          addToSaved,
        });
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

  const numberSheet = (
    <NumberSheet
      item={draft}
      onChange={(item) => {
        if (!isSecondTap()) setDraft(item);
      }}
      onBack={stepBack}
      onRename={rename}
      onDone={() => {
        if (!isSecondTap()) putFood(settleAmount(draft));
      }}
      onRemove={draftIndex == null ? undefined : removeFood}
    />
  );

  const header = (
    <View style={styles.headerContent}>
      <TextInput
        value={values.name}
        onChangeText={(t) => setValues((v) => ({ ...v, name: t.replace(/\n/g, ' ') }))}
        placeholder={isLog ? autoName || 'New meal' : 'Name this meal'}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={isLog ? 'Meal name, optional' : 'Saved meal name'}
        accessibilityHint={isLog ? 'Leave blank to name it after its foods' : undefined}
        autoCapitalize="sentences"
        maxLength={200}
        returnKeyType="done"
        // Long names wrap instead of hiding their start; Enter still finishes.
        multiline
        submitBehavior="blurAndSubmit"
        style={styles.titleInput}
      />
      {visible('name') ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {visible('name')}
        </AppText>
      ) : null}
    </View>
  );

  if (step === 'name' || (step === 'numbers' && draftIndex == null)) {
    const first = values.items.length === 0;
    const renaming = draftIndex != null;
    return (
      <View style={styles.flex}>
        <SheetFrame
          title={renaming ? 'Change the name' : !first ? 'What else?' : isLog ? 'What did you eat?' : 'What’s in it?'}
          onClose={renaming || !first ? stepBack : undefined}
          footer={<Button label="Next" onPress={nameDone} disabled={!draft.name.trim()} />}>
          <FoodFinder
            name={draft.name}
            onChangeName={(name) => setDraft({ ...draft, name })}
            onNext={nameDone}
            autoFocus={focusName}
            onPickFood={renaming ? undefined : (food: Item) => putFood(itemToForm(food))}
            onPickSaved={isNewLog && first ? applySavedMeal : undefined}
          />
        </SheetFrame>
        {step === 'numbers' ? numberSheet : null}
      </View>
    );
  }

  return (
    <View style={styles.flex} onTouchStart={() => setPhotoTurned(false)}>
      <SheetFrame
        header={header}
        footer={
          <>
            {saveError || deleteError ? (
              <ErrorBanner title={deleteError ? 'Couldn’t delete' : 'Couldn’t save'} error={saveError ?? deleteError} />
            ) : null}
            <Button label={saveLabel(mode)} onPress={save} loading={saving} disabled={deleting} />
          </>
        }>
        <View style={styles.meta}>
          <View style={styles.metaRow}>
            {mode.kind === 'log' ? (
              <>
                <Dropdown<MealType>
                  value={values.mealType}
                  options={MEAL_TYPES.map((t) => ({ value: t, label: MEAL_TYPE_LABELS[t] }))}
                  onChange={(t) => setValues((v) => ({ ...v, mealType: t }))}
                  accessibilityLabel="Meal"
                />
                <AppText variant="caption" color="textSecondary" style={styles.when}>
                  {whenText(mode, values.mealType)}
                </AppText>
                <Sticker picture="mug" label="Pin to the Tavern" on={pinned} onPress={() => togglePin(!pinned)} />
                {!pickedSaved ? (
                  <Sticker picture="star" label="Keep in saved meals" on={addToSaved} onPress={() => setAddToSaved(!addToSaved)} />
                ) : differsFromSaved ? (
                  <Sticker
                    picture="star"
                    label={`Also change “${pickedSaved.name}” in saved meals`}
                    on={alsoUpdateSaved}
                    onPress={() => setAlsoUpdateSaved(!alsoUpdateSaved)}
                  />
                ) : null}
              </>
            ) : (
              <AppText variant="caption" color="textSecondary">
                Saved meal · log it in one tap from the Saved tab
              </AppText>
            )}
          </View>
          {isLog && pinned ? (
            <AppText variant="caption" color="textSecondary" accessibilityLiveRegion="polite">
              Everyone in the Tavern sees this dish{cookName ? ` from @${cookName}` : ''}{photo ? ', with its photo' : ''}.
            </AppText>
          ) : null}
          {isLog && addToSaved && !pickedSaved ? (
            <AppText variant="caption" color="textSecondary" accessibilityLiveRegion="polite">
              Goes in your saved meals, to log in one tap next time.
            </AppText>
          ) : null}
          {differsFromSaved && alsoUpdateSaved ? (
            <AppText variant="caption" color="textSecondary" accessibilityLiveRegion="polite">
              “{pickedSaved?.name}” in your saved meals changes too.
            </AppText>
          ) : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.total} accessible accessibilityLabel={`Total ${totals.kcal} calories, ${macroA11y(totals)}`}>
            <View style={styles.totalRow}>
              <CountUp
                value={totals.kcal}
                from={lastTotal}
                style={[styles.totalNumber, narrow && styles.totalNarrow]}
                maxFontSizeMultiplier={1.1}
              />
              <AppText color="textSecondary">kcal</AppText>
            </View>
            <MacroLine grams={totals} />
          </View>
          {isLog ? (
            // Touches on the frame reach it first, then the page, which turns it back over.
            <View onTouchStart={(e) => e.stopPropagation()}>
              <PhotoFrame
                value={photo}
                onChange={changePhoto}
                picker={photoPicker}
                disabled={busy}
                turned={photoTurned}
                onTurn={setPhotoTurned}
              />
            </View>
          ) : null}
        </View>
        {photoPicker.error ? (
          <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
            {photoPicker.error}
          </AppText>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <AppText variant="heading" accessibilityRole="header">
              What’s in it
            </AppText>
            <HandButton
              label="Add"
              hint="Add a food"
              onPress={() => {
                if (!isSecondTap()) startFood(true);
              }}
            />
          </View>
          <FoodList
            items={values.items}
            added={added}
            onOpen={(index) => {
              if (!isSecondTap()) openFood(index);
            }}
          />
          {visible('items') ? (
            <AppText variant="caption" color="danger">
              {visible('items')}
            </AppText>
          ) : null}
        </View>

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
      {step === 'numbers' ? numberSheet : null}
    </View>
  );
}

/** The parts of a meal that a saved meal keeps, to compare. */
const contentOf = ({ name, items }: MealFormValues) =>
  JSON.stringify([
    name.trim(),
    items.map((i) => [i.name, i.amount, i.unit, i.kcal, i.proteinG, i.carbsG, i.fatG, i.fiberG]),
  ]);

/** The photo kept with a saved meal, ready to go on a new entry. */
function photoFrom(savedId: string): PhotoDraft {
  const picked = savedMealPhoto(savedId);
  return picked && { kind: 'picked', picked };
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
    fontFamily: fonts.sansSemiBold,
    fontSize: 24,
    letterSpacing: -0.6,
    color: colors.text,
    minHeight: size.compact,
    paddingVertical: 2,
    paddingHorizontal: 0,
    textAlignVertical: 'center',
  },
  meta: {
    // Room for the pictures to hop.
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hero: {
    // A removed photo falls in front of the list.
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  total: {
    flex: 1,
    gap: spacing.xs,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  totalNumber: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 56,
    lineHeight: 68,
    letterSpacing: -1,
  },
  totalNarrow: {
    fontSize: 44,
    lineHeight: 54,
  },
  when: {
    flex: 1,
  },
  deleteRow: {
    alignItems: 'center',
  },
}));
