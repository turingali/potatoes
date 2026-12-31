import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useListMeals } from '@/api/generated/endpoints';
import type { Meal } from '@/api/generated/model';
import { border, iconSize, palettes, spacing } from '@/constants/theme';
import { dayRange } from '@/lib/meals';
import { usePendingPhoto } from '@/lib/photo-uploads';
import type { PhotoDraft } from '@/lib/photos';
import { themedStyles } from '@/lib/theme';
import { useToday } from '@/lib/use-today';

import { FoodPicture } from './food-picture';
import { HandText } from './hand-drawn';
import { Icon } from './icon';
import { MealIcon } from './meal-icon';
import { photoSource } from './meal-photo';

export const PLATE = 92;
const RIM = 9;
/** How far food may reach over the plate's middle, and how wide a photo with its background still on is. */
const FOOD = { width: 72, height: 64 };
const ROUND = PLATE - RIM * 2 - border.picked * 2;
const BADGE = 26;

export function PhotoPlate({ photo, onPress, disabled, expanded }: {
  photo: PhotoDraft;
  onPress: () => void;
  disabled: boolean;
  expanded: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={photo ? 'Change meal photo' : 'Add meal photo'}
      accessibilityState={{ expanded, busy: disabled }}
      style={({ pressed }) => [styles.plate, pressed && styles.pressed]}>
      <View style={styles.rim} />
      {photo ? (
        <Image
          source={photo.kind === 'saved' ? photoSource(photo.photo) : { uri: photo.picked.uri }}
          style={styles.photo}
          contentFit="cover"
        />
      ) : (
        <Icon name="camera" size={iconSize.lg} color="backdrop" />
      )}
      <View style={[styles.badge, styles.photoBadge]}>
        <View style={styles.badgeFill}>
          <Icon name={photo ? 'edit' : 'add'} size={iconSize.sm} color="onAccent" />
        </View>
      </View>
    </Pressable>
  );
}

/** The ＋: a plate holding the meal logged last today. Empty each morning. New food drops onto it. */
export function Plate({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const { meal, isNew } = useLastMeal();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Log a meal"
      style={({ pressed }) => [styles.plate, pressed && styles.pressed]}>
      <View style={styles.rim} />
      {meal ? (
        <>
          <Dropped key={meal.id} from={isNew ? 0 : 1}>
            <Food meal={meal} />
          </Dropped>
          <View style={styles.badge}>
            <View style={styles.badgeFill}>
              <Icon name="add" size={iconSize.sm} color="onAccent" />
            </View>
          </View>
        </>
      ) : (
        <HandText size={60} allowFontScaling={false} style={styles.empty}>
          +
        </HandText>
      )}
    </Pressable>
  );
}

function Food({ meal }: { meal: Meal }) {
  const pending = usePendingPhoto(meal.id);
  return pending || meal.photo ? (
    <FoodPicture photo={meal.photo} uploading={pending?.photo} room={FOOD} round={ROUND} />
  ) : (
    <MealIcon meal={meal} size={48} />
  );
}

/** Today's meal logged last. `isNew` when it was logged while the plate was up, not when Undo uncovers an older one. */
function useLastMeal() {
  const meals = useListMeals(dayRange(useToday())).data?.meals;
  const meal = meals?.reduce<Meal | undefined>((last, m) => (last && loggedAt(last) >= loggedAt(m) ? last : m), undefined);
  const [seen, setSeen] = useState<{ id?: string; newest: number; isNew: boolean } | null>(null);
  if (meals && (!seen || seen.id !== meal?.id)) {
    const at = meal ? loggedAt(meal) : 0;
    setSeen({ id: meal?.id, newest: Math.max(seen?.newest ?? 0, at), isNew: !!seen && at > seen.newest });
  }
  return { meal, isNew: !!seen?.isNew };
}

const loggedAt = (meal: Meal) => Date.parse(meal.createdAt);

/** Falls onto the plate, squashes a little and settles. `from` 1, it's already there. */
function Dropped({ from, children }: { from: 0 | 1; children: ReactNode }) {
  const styles = useStyles();
  const fallen = useSharedValue<number>(from);
  useEffect(() => {
    fallen.set(withTiming(1, { duration: 520, easing: Easing.linear }));
  }, [fallen]);
  const fall = useAnimatedStyle(() => {
    const at = fallen.get();
    const along = (values: number[]) => interpolate(at, [0, 0.6, 0.8, 1], values);
    return {
      opacity: Math.min(1, at * 3),
      transform: [
        { translateY: along([-190, 4, -5, 0]) },
        { rotate: `${along([-40, 4, -1, 0])}deg` },
        { scale: along([1.5, 0.94, 1.03, 1]) },
      ],
    };
  });
  return <Animated.View style={[styles.food, fall]}>{children}</Animated.View>;
}

/** China stays white in the dark. */
const china = palettes.day;

const useStyles = themedStyles((colors) => ({
  plate: {
    width: PLATE,
    height: PLATE,
    borderRadius: PLATE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: china.surface,
    boxShadow: `0px 5px 16px ${colors.shadow}33`,
  },
  pressed: {
    transform: [{ scale: 0.94 }],
  },
  rim: {
    ...StyleSheet.absoluteFill,
    margin: RIM,
    borderRadius: PLATE / 2,
    borderWidth: border.picked,
    borderColor: china.surfaceMuted,
  },
  food: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    color: china.ink,
  },
  // A ring of the page's colour, so the badge reads as its own thing.
  badge: {
    position: 'absolute',
    top: -spacing.xs / 2,
    right: -spacing.xs / 2,
    padding: spacing.xs,
    borderRadius: BADGE,
    backgroundColor: colors.background,
  },
  badgeFill: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentFill,
  },
  photo: {
    width: ROUND,
    height: ROUND,
    borderRadius: ROUND / 2,
  },
  photoBadge: {
    top: 'auto',
    bottom: -spacing.xs / 2,
    backgroundColor: colors.surface,
  },
}));
