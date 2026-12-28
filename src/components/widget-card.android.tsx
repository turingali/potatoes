import { useQuery } from '@tanstack/react-query';
import { startOfToday } from 'date-fns';
import { StyleSheet, View } from 'react-native';

import { useListMeals } from '@/api/generated/endpoints';
import { radius, spacing } from '@/constants/theme';
import { monthRange, photoByDay } from '@/lib/calendar';
import { thumbnailOf } from '@/lib/calendar-files';
import { ThemeContext, themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { CALENDAR_HEIGHT, CALENDAR_WIDTH, CalendarPicture } from './calendar-picture';
import { showAlert } from './dialog';

const SCALE = 0.36;

/** This month as the home screen widget shows it, and how to put it there. */
export function WidgetCard() {
  const styles = useStyles();
  const today = startOfToday();
  const { data } = useListMeals(monthRange(today));
  const photos = [...photoByDay(data?.meals ?? [], today)];
  const thumbs = useQuery({
    queryKey: ['widget-preview', ...photos.map(([day, photo]) => `${day}:${photo.id}`)],
    queryFn: () =>
      // A photo that can't load leaves its day's number, as on the widget.
      Promise.all(photos.map(async ([day, photo]) => [day, await thumbnailOf(photo).catch(() => null)] as const)),
    enabled: photos.length > 0,
  });
  const links = new Map((thumbs.data ?? []).flatMap(([day, link]) => (link ? [[day, link] as const] : [])));

  const explain = () =>
    showAlert(
      'Add the calendar',
      '1. Go to your home screen and hold an empty spot.\n2. Tap Widgets and find potatoes.\n3. Hold Food calendar and drop it where you like.',
    );

  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary" accessibilityRole="header">
        Home screen widget
      </AppText>
      <View style={styles.card}>
        <View style={styles.preview} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.shrink}>
            {/* Always white, like the widget. */}
            <ThemeContext value="day">
              <CalendarPicture today={today} photos={links} />
            </ThemeContext>
          </View>
        </View>
        <View style={styles.words}>
          <AppText variant="body">Food calendar</AppText>
          <AppText variant="caption" color="textSecondary">
            This month’s food photos on your home screen
          </AppText>
          <View style={styles.button}>
            <Button label="Add widget" icon="add" compact onPress={explain} />
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  preview: {
    width: CALENDAR_WIDTH * SCALE,
    height: CALENDAR_HEIGHT * SCALE,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  shrink: {
    width: CALENDAR_WIDTH,
    height: CALENDAR_HEIGHT,
    transformOrigin: '0% 0%',
    transform: [{ scale: SCALE }],
  },
  words: {
    flex: 1,
    gap: 2,
  },
  button: {
    alignItems: 'flex-start',
    marginTop: spacing.sm,
  },
}));
