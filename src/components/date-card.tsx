import { format } from 'date-fns';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { border, card, radius, spacing } from '@/constants/theme';
import { photoShape } from '@/lib/photo-shape';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { MealIcon } from './meal-icon';
import { photoSource } from './meal-photo';

type Props = {
  /** On the left, in its own shape. */
  picture: ReactNode;
  title: string;
  /** The number that matters, like the calories. */
  amount?: string;
  detail: string;
  day: Date;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint: string;
};

/** One thing that happened on a day: its picture, what it was, and the date on a tear-off calendar. */
export function DateCard({ picture, title, amount, detail, day, onPress, accessibilityLabel, accessibilityHint }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.picture}>{picture}</View>
      <View style={styles.text}>
        <AppText variant="row" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {amount ? <AppText variant="caption">{amount}</AppText> : null}
          {amount ? ' · ' : ''}
          {detail}
        </AppText>
      </View>
      <View style={styles.date}>
        <View style={styles.strip} />
        <AppText variant="heading" maxFontSizeMultiplier={1.1}>
          {format(day, 'dd')}
        </AppText>
        <AppText variant="caption" maxFontSizeMultiplier={1.1}>
          {format(day, 'MMM').toUpperCase()}
        </AppText>
      </View>
    </Pressable>
  );
}

/** A meal's photo, even while it's still uploading, or its pixel picture. */
export function MealPicture({ meal }: { meal: Meal }) {
  const styles = useStyles();
  const pending = usePendingPhoto(meal.id);
  const photo = pending?.photo ?? meal.photo;
  if (!photo) return <MealIcon meal={meal} size={48} />;
  const source = pending ? { uri: pending.photo.uri } : photoSource(meal.photo!);
  return <Image source={source} style={[styles.photo, photoShape(photo)]} contentFit="cover" transition={150} accessible={false} />;
}

const PICTURE = 64;
const DATE_HEIGHT = 56;

const useStyles = themedStyles((colors) => ({
  card: {
    ...card(colors),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  picture: {
    width: PICTURE,
    height: PICTURE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  date: {
    width: 48,
    height: DATE_HEIGHT,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: border.hold,
    borderColor: colors.border,
    backgroundColor: colors.raised,
    boxShadow: `0px 2px 6px ${colors.shadow}1F`,
    overflow: 'hidden',
  },
  strip: {
    alignSelf: 'stretch',
    height: spacing.sm,
    backgroundColor: colors.accentFill,
  },
}));
