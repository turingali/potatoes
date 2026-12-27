import { StyleSheet, View } from 'react-native';

import { spacing, type ThemeName } from '@/constants/theme';
import { chooseTheme, useChosenTheme } from '@/lib/theme';

import { AppText } from './app-text';
import { SegmentedControl, type Segment } from './segmented-control';

const THEMES: Segment<ThemeName>[] = [
  { key: 'day', label: 'Day' },
  { key: 'dark', label: 'Dark' },
];

/** Switches the app between the day and dark themes. */
export function ThemePicker() {
  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary" accessibilityRole="header">
        Theme
      </AppText>
      <SegmentedControl<ThemeName> segments={THEMES} selected={useChosenTheme()} onSelect={chooseTheme} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
});
