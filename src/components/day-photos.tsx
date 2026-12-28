import { format, isSameDay } from 'date-fns';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import type { Meal, Photo } from '@/api/generated/model';
import { iconSize, radius, spacing } from '@/constants/theme';
import { formatNumber, formatTime } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { HandText } from './hand-drawn';
import { Icon } from './icon';
import { photoSource } from './meal-photo';

type Props = {
  day: Date;
  /** Any meals; only this day's with a photo are shown. */
  meals: Meal[];
  /** The photo that was tapped. It comes first, then the rest from morning to night. */
  first?: Photo;
  onClose: () => void;
  onOpenDay: () => void;
};

/** One day's food photos. Swipe sideways when there are several. */
export function DayPhotos({ day, meals, first, onClose, onOpenDay }: Props) {
  const styles = useStyles();
  const window = useWindowDimensions();
  const size = Math.min(window.width - spacing.lg * 2, window.height * 0.55);
  const [index, setIndex] = useState(0);
  const shown = meals
    .filter((m) => m.photo && isSameDay(new Date(m.eatenAt), day))
    .sort(
      (a, b) =>
        Number(b.photo?.id === first?.id) - Number(a.photo?.id === first?.id) ||
        new Date(a.eatenAt).getTime() - new Date(b.eatenAt).getTime(),
    );

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.screen}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
        <View style={[styles.card, { width: size }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <HandText size={26} accessibilityRole="header" style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {format(day, 'EEE, d MMMM')}
            </HandText>
            {shown.length > 1 ? (
              <AppText variant="caption" color="textSecondary">
                {Math.min(index + 1, shown.length)} of {shown.length}
              </AppText>
            ) : null}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photos" style={styles.close}>
              <Icon name="close" size={iconSize.md} color="accent" />
            </Pressable>
          </View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(e) => setIndex(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / size)))}
            style={styles.pages}>
            {shown.map((meal) => (
              <View key={meal.id} style={{ width: size }}>
                <Image
                  source={photoSource(meal.photo!)}
                  style={[styles.photo, { width: size, height: size }]}
                  contentFit="contain"
                  transition={150}
                  accessibilityLabel={`Photo of ${meal.name}`}
                />
                <View style={styles.caption}>
                  <AppText variant="heading" numberOfLines={2}>
                    {meal.name}
                  </AppText>
                  <AppText variant="caption" color="textSecondary">
                    {formatTime(meal.eatenAt)}
                    {meal.totals.kcal > 0 ? ` · ${formatNumber(meal.totals.kcal)} kcal` : ''}
                  </AppText>
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={styles.action}>
            <Button label="See the whole day" variant="secondary" onPress={onOpenDay} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.photoScrim,
  },
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
  },
  title: {
    flex: 1,
  },
  close: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pages: {
    flexGrow: 0,
  },
  photo: {
    backgroundColor: colors.surfaceMuted,
  },
  caption: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: 2,
  },
  action: {
    padding: spacing.lg,
  },
}));
