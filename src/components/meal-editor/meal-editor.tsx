import { format, isToday, isYesterday } from 'date-fns';
import { useEffect, useState } from 'react';
import { BackHandler, Keyboard, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import type { Item, Meal } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showAlert } from '@/components/dialog';
import { Dropdown } from '@/components/dropdown';
import { ErrorBanner } from '@/components/error-banner';
import { HandButton } from '@/components/hand-button';
import { HandText } from '@/components/hand-drawn';
import { macroA11y, MacroNotes } from '@/components/macro-line';
import { usePhotoPicker } from '@/components/meal-photo';
import { DishShareSheet } from '@/components/share-card/dish-share-sheet';
import { SheetFrame } from '@/components/sheet-frame';
import { fonts, size, spacing } from '@/constants/theme';
import {
  defaultMealName,
  firstInvalidItem,
  itemToForm,
  newItem,
  settleAmount,
  typedIn,
  validateMealForm,
  type ItemFormValues,
  type MealFormValues,
} from '@/lib/meal-form';
import { logAgain } from '@/lib/log-again';
import { defaultEatenAt, MEAL_TYPE_LABELS, MEAL_TYPES, type MealType } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { formTotals } from '@/lib/nutrition';
import { usualMealPhoto, type PhotoDraft } from '@/lib/photos';
import { knownNumbers } from '@/lib/share-cards';
import { whenEaten } from '@/lib/share-dish';
import { themedStyles, useColors } from '@/lib/theme';
import { useConfirmDiscard } from '@/lib/unsaved-changes';
import type { UsualMeal } from '@/lib/usual-meals';

import { CountUp } from './count-up';
import { FoodFinder } from './food-finder';
import { FoodList } from './food-list';
import { NumberSheet } from './number-sheet';
import { PhotoFrame } from './photo-frame';
import { useMealActions } from './use-meal-actions';
import { useStep } from './use-step';

type Props = {
  /** The day it's logged for. */
  day: Date;
  /** Set when editing a meal that's already logged. */
  meal?: Meal;
  initial: MealFormValues;
  initialPhoto?: PhotoDraft;
};

/** Naming a food, typing its numbers, or looking at the whole meal. */
type Step = 'name' | 'numbers' | 'plate';

/** Asks one thing at a time: what the food is, then its numbers. Then shows the meal to save. */
export function MealEditor({ day, meal, initial, initialPhoto = null }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();

  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const { step, setStep, isSecondTap } = useStep<Step>(initial.items.length > 0 ? 'plate' : 'name');
  /** The food being named or numbered. It joins the meal on Done. */
  const [draft, setDraft] = useState(newItem);
  /** Which food in the meal `draft` is, or null for a new one. */
  const [draftIndex, setDraftIndex] = useState<number | null>(null);
  // Opening the sheet leaves the keyboard closed, so foods from before are in view.
  const [focusName, setFocusName] = useState(false);
  const [photo, setPhoto] = useState(initialPhoto);
  const [openedPhoto] = useState(initialPhoto);
  const photoPicker = usePhotoPicker(setPhoto);
  const [sharing, setSharing] = useState(false);
  const [photoTurned, setPhotoTurned] = useState(false);
  /** Foods added since the page opened, newest last. */
  const [added, setAdded] = useState<string[]>([]);
  /** The food just added, until the next thing is opened. */
  const [arriving, setArriving] = useState<string | null>(null);
  const { saving, deleting, saveError, deleteError, ...actions } = useMealActions(meal);
  const busy = saving || deleting;
  /** A logged meal is mostly opened to look at, so Save shows up once something is different. */
  const contentsWith = (items: ItemFormValues[]) => JSON.stringify({ values: typedIn({ ...values, items }), photo });
  const contents = contentsWith(values.items);
  const [opened] = useState(contents);
  const canSave = !meal || contents !== opened;
  /** The open food counts too, once it differs from the one in the meal. */
  const contentsWithDraft =
    draftIndex != null ? contentsWith(values.items.map((it, i) => (i === draftIndex ? draft : it))) : contents;
  const newFood = draftIndex == null && draft.name.trim() !== '' && draft;
  const allowClosing = useConfirmDiscard({ contents: contentsWithDraft, newFood }, busy);

  const { data: parsed, errors } = validateMealForm(values);
  const visible = (key: string) => (submitted ? errors[key] : undefined);
  const totals = formTotals(values.items);
  const autoName = defaultMealName(values.items);
  /** The total when the page was last in view, to count up from. */
  const [lastTotal, setLastTotal] = useState(totals.kcal);

  // ---- Steps ----

  const showPlate = () => {
    setDraft(newItem());
    setDraftIndex(null);
    setStep('plate');
  };

  const startFood = (focus: boolean) => {
    setLastTotal(totals.kcal);
    setArriving(null);
    setDraft(newItem());
    setDraftIndex(null);
    setFocusName(focus);
    setStep('name');
  };

  const openFood = (index: number) => {
    setArriving(null);
    setDraft(values.items[index]);
    setDraftIndex(index);
    setStep('numbers');
  };

  const rename = () => {
    setLastTotal(totals.kcal);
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
    if (draftIndex == null) {
      setAdded([...added, food.key]);
      setArriving(food.key);
    }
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

  /** One tap logs a meal from before as it was, so the page has nothing left to ask. */
  const pickMeal = (usual: UsualMeal) => {
    if (isSecondTap()) return;
    Keyboard.dismiss();
    logAgain({ ...usual, photo: usualMealPhoto(usual) }, day, values.mealType);
    allowClosing();
    router.back();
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
      await actions.save(day, parsed, { photo, photoChanged: photo !== openedPhoto });
      allowClosing();
      router.back();
    } catch {
      // The failed mutation's error is shown above Save.
    }
  };

  const confirmDelete = () => {
    if (!meal) return;
    showAlert(`Delete "${meal.name}"?`, 'This removes it from your log. You can’t undo this.', [
      { text: 'Keep meal', style: 'cancel' },
      {
        text: 'Delete meal',
        style: 'destructive',
        onPress: async () => {
          try {
            await actions.remove(meal.id);
            allowClosing();
            router.back();
          } catch {
            // Shown at the bottom of the page.
          }
        },
      },
    ]);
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
    <View>
      <TextInput
        value={values.name}
        onChangeText={(t) => setValues((v) => ({ ...v, name: t.replace(/\n/g, ' ') }))}
        placeholder={autoName || 'New meal'}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel="Meal name, optional"
        accessibilityHint="Leave blank to name it after its foods"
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
      <View style={styles.metaRow}>
        <Dropdown<MealType>
          value={values.mealType}
          options={MEAL_TYPES.map((t) => ({ value: t, label: MEAL_TYPE_LABELS[t] }))}
          onChange={(t) => setValues((v) => ({ ...v, mealType: t }))}
          accessibilityLabel="Meal"
        />
        <AppText variant="caption" color="textSecondary">
          {whenText(day, meal, values.mealType)}
        </AppText>
        {meal ? (
          <View style={styles.share}>
            <HandButton
              label="Share"
              hint="Share this meal as a picture"
              onPress={() => {
                Keyboard.dismiss();
                setSharing(true);
              }}
              disabled={busy}
            />
          </View>
        ) : null}
      </View>
    </View>
  );

  if (step === 'name' || (step === 'numbers' && draftIndex == null)) {
    const first = values.items.length === 0;
    const renaming = draftIndex != null;
    return (
      <View style={styles.flex}>
        <SheetFrame
          key="food"
          title={renaming ? 'Change the name' : first ? 'What did you eat?' : 'What else?'}
          onClose={renaming || !first ? stepBack : undefined}
          footer={<Button label="Next" onPress={nameDone} disabled={!draft.name.trim()} />}>
          <FoodFinder
            name={draft.name}
            onChangeName={(name) => setDraft({ ...draft, name })}
            onNext={nameDone}
            autoFocus={focusName}
            onPickFood={renaming ? undefined : (food: Item) => putFood(itemToForm(food))}
            // Not once there's a photo or a name, which it would throw away.
            onPickMeal={!meal && first && !photo && !values.name.trim() ? pickMeal : undefined}
          />
        </SheetFrame>
        {step === 'numbers' ? numberSheet : null}
      </View>
    );
  }

  return (
    <View style={styles.flex} onTouchStart={() => setPhotoTurned(false)}>
      <SheetFrame
        key="meal"
        header={header}
        floating={
          <>
            {(canSave && saveError) || deleteError ? (
              <View style={styles.error}>
                <ErrorBanner title={deleteError ? 'Couldn’t delete' : 'Couldn’t save'} error={saveError ?? deleteError} />
              </View>
            ) : null}
            {canSave ? (
              <Animated.View entering={meal ? FadeInDown.springify() : undefined} exiting={FadeOutDown.duration(150)}>
                <Button floating icon="check" label="Save" onPress={save} loading={saving} disabled={deleting} />
              </Animated.View>
            ) : null}
          </>
        }>
        <View style={styles.hero}>
          {/* Touches on the frame reach it first, then the page, which turns it back over. */}
          <View onTouchStart={(e) => e.stopPropagation()}>
            <PhotoFrame
              value={photo}
              onChange={setPhoto}
              picker={photoPicker}
              disabled={busy}
              turned={photoTurned}
              onTurn={setPhotoTurned}
              summary={`${totals.kcal} calories, ${macroA11y(totals)}`}>
              <View style={styles.kcal}>
                <CountUp value={totals.kcal} from={lastTotal} size={40} />
                <HandText size={26} color="textSecondary" maxFontSizeMultiplier={1.1}>
                  kcal
                </HandText>
              </View>
              <MacroNotes grams={totals} />
            </PhotoFrame>
          </View>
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
            arriving={arriving}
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

        {meal ? (
          <View style={styles.deleteRow}>
            <HandButton
              label={deleting ? 'Deleting…' : 'Delete'}
              hint="Delete meal"
              color="danger"
              onPress={confirmDelete}
              disabled={busy}
            />
          </View>
        ) : null}
      </SheetFrame>
      {step === 'numbers' ? numberSheet : null}
      {meal ? (
        <DishShareSheet
          dish={{
            from: 'meal',
            name: values.name.trim() || autoName || meal.name,
            detail: whenEaten(new Date(meal.eatenAt), values.mealType),
            photo: !photo
              ? null
              : photo.kind === 'saved'
                ? { uri: photo.photo.url, cacheKey: photo.photo.id }
                : { uri: photo.picked.uri },
            numbers: knownNumbers({ ...totals, partial: totals.missingKcal > 0 }),
            // The day's meals come as they were saved, so it waits until this one is.
            day: canSave ? undefined : new Date(meal.eatenAt),
          }}
          visible={sharing}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </View>
  );
}

function whenText(day: Date, meal: Meal | undefined, mealType: MealType) {
  if (!meal && isToday(day)) return 'Today · now';
  const at = meal ? new Date(meal.eatenAt) : defaultEatenAt(day, mealType);
  const dayText = isToday(at) ? 'Today' : isYesterday(at) ? 'Yesterday' : format(at, 'EEE d MMM');
  return `${dayText} · ${format(at, 'h:mm a')}`;
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  titleInput: {
    // No lineHeight: on Android a TextInput with a tight line height clips the top of its text.
    fontFamily: fonts.sansSemiBold,
    fontSize: 24,
    letterSpacing: -0.6,
    color: colors.text,
    minHeight: size.compact,
    // About three lines; a longer name scrolls instead of pushing the meal away.
    maxHeight: 104,
    paddingVertical: 2,
    paddingHorizontal: 0,
    textAlignVertical: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  share: {
    flex: 1,
    alignItems: 'flex-end',
    // Reaches past the header to line up with the close button above and Add below.
    marginRight: -(size.compact + spacing.md),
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
    alignItems: 'center',
    // Its tilted corner reaches above it.
    paddingTop: spacing.lg,
  },
  kcal: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  error: {
    alignSelf: 'stretch',
  },
  deleteRow: {
    alignItems: 'center',
  },
}));
