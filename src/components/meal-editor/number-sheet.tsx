import { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Dropdown } from '@/components/dropdown';
import { FoodIcon } from '@/components/food-icon';
import { HandText } from '@/components/hand-drawn';
import type { usePhotoPicker } from '@/components/meal-photo';
import { PhotoPlate, PLATE } from '@/components/plate';
import { TextField } from '@/components/text-field';
import { RoundButton } from '@/components/round-button';
import { BAR_TITLE, radius, size, spacing } from '@/constants/theme';
import {
  hasNutrition,
  itemToForm,
  itemErrorKey,
  settleAmount,
  updateItem,
  validateMealForm,
  type ItemField,
  type ItemFormValues,
} from '@/lib/meal-form';
import { formatNumber, UNIT_LABELS, UNITS, type Unit } from '@/lib/meals';
import { pressKey } from '@/lib/number-pad';
import { checkEnergy, parseNutrients } from '@/lib/nutrition';
import type { PhotoDraft } from '@/lib/photos';
import type { UsualMeal } from '@/lib/usual-meals';
import { themedStyles } from '@/lib/theme';

import { FoodFinder } from './food-finder';
import { NumberDial } from './number-dial';
import { NumberPad } from './number-pad';

type NumberField = Exclude<ItemField, 'name' | 'unit'>;

const NUMBERS: { field: NumberField; label: string }[] = [
  { field: 'amount', label: 'Amount' },
  { field: 'kcal', label: 'Calories' },
  { field: 'proteinG', label: 'Protein' },
  { field: 'carbsG', label: 'Carbs' },
  { field: 'fatG', label: 'Fat' },
  { field: 'fiberG', label: 'Fiber' },
];
const CALORIES = 1;

type Props = {
  item: ItemFormValues;
  onChange: (item: ItemFormValues) => void;
  /** Back to where it was opened from. */
  onBack: () => void;
  title: string;
  picker?: ReturnType<typeof usePhotoPicker>;
  photoOptions: boolean;
  setPhotoOptions: (open: boolean) => void;
  photo: PhotoDraft;
  onPickMeal?: (meal: UsualMeal) => void;
  onDone: () => void;
  /** Only for a food that's already in the meal. */
  onRemove?: () => void;
};

export function NumberSheet({ item, onChange, onBack, title, onDone, onRemove, picker, photo, onPickMeal, photoOptions, setPhotoOptions }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const input = useRef<TextInputInstance>(null);
  const [typing, setTyping] = useState(!onRemove);
  const [index, setIndex] = useState(CALORIES);
  const [tried, setTried] = useState(false);

  const { field } = NUMBERS[index];
  const { errors } = validateMealForm({ name: '', mealType: 'snack', items: [item] });
  // An amount passes through 0 on the way to 0.5, so it's only checked on Done.
  const error = field !== 'amount' || tried ? errors[itemErrorKey(0, field)] : undefined;

  const numbers = () => {
    setPhotoOptions(false);
    Keyboard.dismiss();
    setTyping(false);
  };

  const pick = (source: 'camera' | 'library') => {
    setPhotoOptions(false);
    void picker?.pick(source);
  };

  const show = (next: number) => {
    numbers();
    // Numbers typed before the amount are for that amount from now on.
    if (field === 'amount') onChange(settleAmount(item));
    setIndex(next);
  };

  const done = () => {
    if (!item.name.trim()) {
      input.current?.focus();
      return;
    }
    const wrong = NUMBERS.findIndex((n) => errors[itemErrorKey(0, n.field)]);
    if (wrong < 0) return onDone();
    setTried(true);
    setIndex(wrong);
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[StyleSheet.absoluteFill, styles.container, { paddingTop: insets.top }]}
      accessibilityViewIsModal
    >
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, styles.scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onBack} accessible={false} />
      </Animated.View>

      <Animated.View
        entering={SlideInDown.duration(260)}
        exiting={SlideOutDown.duration(200)}
        style={styles.sheet}
      >
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
          <View style={[styles.surface, picker && styles.raisedSurface]} />
          {picker ? (
            <View style={styles.plate}>
              <PhotoPlate
                photo={photo}
                disabled={picker.busy}
                expanded={photoOptions}
                onPress={() => {
                  Keyboard.dismiss();
                  setPhotoOptions(!photoOptions);
                }}
              />
              <View style={styles.close}>
                <RoundButton icon="close" label="Close" onPress={onBack} />
              </View>
            </View>
          ) : null}
          <View style={[styles.header, picker && styles.centerHeader]}>
            <HandText size={BAR_TITLE} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
              {title}
            </HandText>
            {onRemove ? <RoundButton icon="trash" label={`Remove ${item.name}`} onPress={onRemove} /> : null}
            {!picker ? <RoundButton icon="close" label="Close" onPress={onBack} /> : null}
          </View>
          <View style={styles.row}>
            <TextField
              ref={input}
              grow
              label="Food name"
              hideLabel
              placeholder="Food name"
              centeredLine={!!picker}
              leading={picker ? undefined : <FoodIcon name={item.name} />}
              value={item.name}
              onChangeText={(name) => onChange({ ...item, name })}
              autoFocus={!onRemove}
              onFocus={() => {
                setPhotoOptions(false);
                setTyping(true);
              }}
              maxLength={200}
              autoCapitalize="sentences"
              returnKeyType="next"
              onSubmitEditing={numbers}
            />
          </View>
          {picker?.error ? (
            <AppText variant="caption" color="danger" style={styles.centered}>
              {picker.error}
            </AppText>
          ) : null}

          <NumberDial
            numbers={NUMBERS.map((n) => ({ label: n.label, value: item[n.field], unit: unitOf(n.field, item.unit) }))}
            index={index}
            onIndexChange={show}
          />

          <View style={styles.under}>
            {error ? (
              <AppText variant="caption" color="danger" style={styles.centered} accessibilityLiveRegion="polite">
                {error}
              </AppText>
            ) : field === 'amount' ? (
              <Dropdown<Unit>
                value={item.unit}
                options={UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
                onChange={(unit) => onChange(updateItem(item, 'unit', unit))}
                accessibilityLabel="Unit"
              />
            ) : (
              <Hint item={item} field={field} />
            )}
          </View>

          {typing && !photoOptions && !onRemove && !item.amount && !hasNutrition(item) && !picker?.busy ? (
            <FoodFinder
              name={item.name}
              onPickFood={(food) => {
                numbers();
                onChange(itemToForm(food));
              }}
              onPickMeal={
                onPickMeal &&
                ((meal) => {
                  numbers();
                  onPickMeal(meal);
                })
              }
            />
          ) : null}
          <View key={photoOptions ? 'photos' : typing ? 'name' : 'numbers'} style={styles.bottom}>
            {photoOptions && picker ? (
              <>
                <Button label="Take photo" icon="camera" onPress={() => pick('camera')} />
                <Button label="Choose from gallery" icon="photo" variant="secondary" onPress={() => pick('library')} />
                {photo ? (
                  <Button label="Remove photo" icon="trash" variant="ghost" onPress={() => {
                    picker.remove();
                    setPhotoOptions(false);
                  }} />
                ) : null}
                <Button label="Cancel" variant="ghost" onPress={() => setPhotoOptions(false)} />
              </>
            ) : typing ? (
              <Button label="Next" onPress={numbers} disabled={picker?.busy} />
            ) : (
              <>
                <NumberPad
                  decimals={field !== 'kcal'}
                  onKey={(key) => {
                    const next = pressKey(item[field], key, field !== 'kcal');
                    if (next !== item[field]) onChange(updateItem(item, field, next));
                  }}
                  onClear={() => onChange(updateItem(item, field, ''))}
                />
                <Button label={item.name.trim() ? 'Done' : 'Add food name'} onPress={done} disabled={picker?.busy} />
              </>
            )}
          </View>
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

/** Under the calories: a warning when they're far from what the protein, carbs and fat add up to. */
function Hint({ item, field }: { item: ItemFormValues; field: NumberField }) {
  const styles = useStyles();
  const check = checkEnergy(parseNutrients(item));
  if (field !== 'kcal' || check.kind === 'ok') return null;
  return (
    <AppText variant="caption" color="danger" style={styles.centered}>
      Protein, carbs and fat add up to about {formatNumber(check.estimate)} kcal
    </AppText>
  );
}

const unitOf = (field: NumberField, unit: Unit) => (field === 'amount' ? unit : field === 'kcal' ? 'kcal' : 'g');

const useStyles = themedStyles((colors) => ({
  scrim: {
    backgroundColor: colors.scrim,
  },
  container: {
    justifyContent: 'flex-end',
  },
  sheet: {
    flexShrink: 1,
  },
  surface: {
    ...StyleSheet.absoluteFill,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  raisedSurface: { top: PLATE / 2 },
  plate: { alignItems: 'center' },
  centerHeader: {
    justifyContent: 'center',
    paddingTop: spacing.xs,
    paddingBottom: 0,
  },
  title: { flexShrink: 1 },
  close: { position: 'absolute', right: spacing.lg, bottom: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  under: {
    minHeight: size.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  centered: {
    textAlign: 'center',
  },
  bottom: {
    paddingTop: spacing.sm,
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
}));
