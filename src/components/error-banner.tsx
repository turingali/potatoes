import { View } from 'react-native';

import { describeError } from '@/api/client';
import { radius, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

/** What went wrong with the last save or delete, shown above a sheet's main button. */
export function ErrorBanner({ title, error }: { title: string; error: unknown }) {
  const styles = useStyles();
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <AppText variant="label" color="danger">
        {title}
      </AppText>
      <AppText variant="caption" color="danger">
        {describeError(error)}
      </AppText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  banner: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
}));
