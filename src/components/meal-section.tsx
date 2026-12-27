import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import {
  formatAmount,
  formatNumber,
  formatTime,
  MEAL_TYPE_LABELS,
  type MealType,
} from '@/lib/meals';
import { mealHasKcal, sumMeals } from '@/lib/nutrition';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';
import { photoSource } from './meal-photo';
import { PhotoPeek } from './photo-peek';
import { Sprite } from './pixel';

type Props = {
  mealType: MealType;
  meals: Meal[];
  onPressMeal: (meal: Meal) => void;
};

/** One meal slot (e.g. Lunch) with its entries and subtotal. Only rendered when it has meals. */
export function MealSection({ mealType, meals, onPressMeal }: Props) {
  const styles = useStyles();
  const label = MEAL_TYPE_LABELS[mealType];
  const { kcal } = sumMeals(meals);
  const hasKcal = meals.some(mealHasKcal);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <AppText variant="heading" accessibilityRole="header">
          {label}
        </AppText>
        {hasKcal ? (
          <AppText variant="label" color="textSecondary" tabular>
            {formatNumber(kcal)} kcal
          </AppText>
        ) : null}
      </View>

      <View style={styles.card}>
        {meals.map((meal, i) => (
          <MealRow key={meal.id} meal={meal} onPress={() => onPressMeal(meal)} divider={i > 0} />
        ))}
      </View>
    </View>
  );
}

function MealRow({ meal, onPress, divider }: { meal: Meal; onPress: () => void; divider: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const time = formatTime(meal.eatenAt);
  const single = meal.items.length === 1 ? meal.items[0] : null;
  // One item named like the meal: show its amount. Otherwise list what's in it.
  const detail =
    single && single.name === meal.name
      ? formatAmount(single.amount, single.unit)
      : meal.items.map((i) => i.name).join(', ');
  const kcal = mealHasKcal(meal) ? `${formatNumber(meal.totals.kcal)} kcal` : '—';

  // A photo still uploading shows from the phone until the server has it.
  const pending = usePendingPhoto(meal.id);
  const photo = pending
    ? { source: { uri: pending.photo.uri }, width: pending.photo.width, height: pending.photo.height }
    : meal.photo
      ? { source: photoSource(meal.photo), width: meal.photo.width, height: meal.photo.height }
      : null;

  // Hold to peek at the photo. Letting go closes it — unless the finger lifted right as it
  // opened (Android hands the touch to the popup), in which case a tap closes it.
  const [peeking, setPeeking] = useState(false);
  const peekOpenedAt = useRef(0);

  return (
    <>
      <Pressable
        onPress={onPress}
        onLongPress={
          photo
            ? () => {
                peekOpenedAt.current = Date.now();
                setPeeking(true);
              }
            : undefined
        }
        delayLongPress={300}
        onPressOut={() => {
          if (peeking && Date.now() - peekOpenedAt.current > 250) setPeeking(false);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${meal.name}, ${detail}, ${time}, ${mealHasKcal(meal) ? kcal : 'no calories'}`}
        accessibilityHint={photo ? 'Opens the meal to edit. Hold to see the photo.' : 'Opens the meal to edit'}
        accessibilityActions={photo ? [{ name: 'longpress', label: 'See photo' }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') setPeeking(true);
        }}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        {divider ? <View style={styles.divider} /> : null}
        <View style={styles.thumb}>
          {photo ? (
            <Image source={photo.source} style={styles.thumbImage} contentFit="cover" transition={150} />
          ) : (
            <Icon name="meal" size={22} color="textTertiary" />
          )}
          {pending ? (
            <View style={styles.uploading} accessibilityLabel="Photo uploading">
              <ActivityIndicator size="small" color={colors.onPhoto} />
            </View>
          ) : null}
        </View>
        <View style={styles.rowText}>
          <View style={styles.nameRow}>
            <AppText variant="body" numberOfLines={1} style={styles.flexShrink}>
              {meal.name}
            </AppText>
            {meal.sharedAt ? (
              <View accessible accessibilityLabel="Pinned to the Tavern">
                <Sprite name="pin" scale={2} />
              </View>
            ) : null}
          </View>
          <AppText variant="caption" color="textSecondary" numberOfLines={1}>
            {detail} · {time}
          </AppText>
        </View>
        <AppText variant="label" color={mealHasKcal(meal) ? 'text' : 'textTertiary'} tabular>
          {kcal}
        </AppText>
      </Pressable>
      {photo ? (
        <PhotoPeek
          visible={peeking}
          onClose={() => setPeeking(false)}
          source={photo.source}
          width={photo.width}
          height={photo.height}
          title={meal.name}
          subtitle={`${detail} · ${time} · ${kcal}`}
        />
      ) : null}
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  divider: {
    position: 'absolute',
    top: 0,
    left: spacing.md + 56 + spacing.md,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  uploading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  flexShrink: {
    flexShrink: 1,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
}));
