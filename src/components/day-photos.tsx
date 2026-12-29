import { format, isSameDay } from 'date-fns';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Meal, Photo } from '@/api/generated/model';
import { BAR_TITLE, iconSize, size, spacing, typography } from '@/constants/theme';
import { formatNumber, formatTime } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { HandText } from './hand-drawn';
import { Icon } from './icon';
import { photoSource } from './meal-photo';
import { Print, usePrintWidth } from './print';

type Props = {
  day: Date;
  /** Any meals; only this day's with a photo are shown. */
  meals: Meal[];
  /** The photo that was tapped. It comes first, then the rest from morning to night. */
  first?: Photo;
  onClose: () => void;
  onOpenDay: () => void;
};

const NAME = 33;
/** How far the name follows the phone's text size. */
const NAME_GROWS = 1.3;
const TILTS = ['-2.5deg', '1.5deg', '-1.5deg'];

/** One day's food photos, as prints in each photo's own shape. Swipe sideways when there are several. */
export function DayPhotos({ day, meals, first, onClose, onOpenDay }: Props) {
  const styles = useStyles();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const printWidth = usePrintWidth();
  // What the date, the words under the photo and the button leave free, even with a two-line name.
  const words = 2 * NAME * 1.25 * Math.min(fontScale, NAME_GROWS) + typography.caption.lineHeight * fontScale + spacing.xl + spacing.md;
  const button = Math.max(size.control, typography.label.lineHeight * fontScale + spacing.xl);
  const tallest = Math.max(120, height - insets.top - insets.bottom - 2 * spacing.sm - size.control - 2 * spacing.xl - words - button);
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
      <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.sm }]} accessibilityViewIsModal>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
        <View style={[styles.header, { width: printWidth }]}>
          <HandText
            size={BAR_TITLE}
            color="onPhoto"
            accessibilityRole="header"
            style={styles.flex}
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}>
            {format(day, 'EEE, d MMM')}
          </HandText>
          {shown.length > 1 ? (
            <AppText variant="caption" color="onPhoto">
              {Math.min(index + 1, shown.length)} of {shown.length}
            </AppText>
          ) : null}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photos" style={styles.close}>
            <Icon name="close" size={iconSize.lg} color="onPhoto" />
          </Pressable>
        </View>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => setIndex(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)))}
          style={[styles.pages, { width }]}>
          {shown.map((meal, i) => (
            // Beside the print is still the backdrop, which closes; the print itself doesn't.
            <Pressable key={meal.id} onPress={onClose} accessible={false} style={[styles.page, { width }]}>
              <Pressable onPress={() => {}} accessible={false}>
                <Print
                  size={{ width: meal.photo!.width, height: meal.photo!.height, tallest }}
                  tilt={TILTS[i % TILTS.length]}
                  photo={
                    <Image
                      source={photoSource(meal.photo!)}
                      style={styles.flex}
                      contentFit="contain"
                      transition={150}
                      accessibilityLabel={`Photo of ${meal.name}`}
                    />
                  }>
                  <HandText size={NAME} numberOfLines={2} maxFontSizeMultiplier={NAME_GROWS}>
                    {meal.name}
                  </HandText>
                  <AppText variant="caption" color="textSecondary">
                    {formatTime(meal.eatenAt)}
                    {meal.totals.kcal > 0 ? ` · ${formatNumber(meal.totals.kcal)} kcal` : ''}
                  </AppText>
                </Print>
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ width: printWidth }}>
          <Button label="See the whole day" variant="secondary" onPress={onOpenDay} />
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  close: {
    width: 48,
    height: 48,
    // Its cross lines up with the print's edge.
    marginRight: -spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pages: {
    flexGrow: 0,
  },
  // Room for the tilted corners and the shadow.
  page: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
}));
