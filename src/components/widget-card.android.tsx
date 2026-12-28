import { requireNativeModule } from 'expo';
import { widgetsDirectory } from 'expo-widgets';
import { StyleSheet, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { latestCalendarPicture } from '@/lib/calendar-files';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { showAlert } from './dialog';

/** Our own Android code, in modules/widget-pin. */
const WidgetPin = requireNativeModule<{ add(widget: string, picture: string | null): Promise<boolean> }>('WidgetPin');

/** Opens the phone's own "Add to Home screen?" sheet, showing this month's calendar. */
async function addWidget() {
  let asked = false;
  try {
    asked = await WidgetPin.add('CalendarWidget', latestCalendarPicture(widgetsDirectory!));
  } catch (e) {
    console.warn('Could not ask to add the widget', e);
  }
  if (!asked) {
    showAlert(
      'Your home screen can’t add it from here',
      'Hold an empty spot on your home screen, tap Widgets, and look for potatoes.',
    );
  }
}

export function WidgetCard() {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary" accessibilityRole="header">
        Home screen widget
      </AppText>
      <View style={styles.row}>
        <View style={styles.words}>
          <AppText variant="body">Food calendar</AppText>
          <AppText variant="caption" color="textSecondary">
            This month’s food photos
          </AppText>
        </View>
        <Button label="Add" variant="secondary" compact onPress={() => void addWidget()} />
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  words: {
    flex: 1,
    gap: 2,
  },
}));
