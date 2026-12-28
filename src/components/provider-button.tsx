import { ActivityIndicator, Pressable, View } from 'react-native';

import { border, faded, radius, size, spacing } from '@/constants/theme';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';

export type ProviderKey = 'google' | 'strava' | 'chesscom';

// Brand mark colours, used only for the small letter badge.
const BADGES: Record<ProviderKey, { letter: string; color: string }> = {
  google: { letter: 'G', color: '#4285F4' },
  strava: { letter: 'S', color: '#FC4C02' },
  chesscom: { letter: '♞', color: '#5D9948' },
};

type Props = {
  provider: ProviderKey;
  label: string;
  onPress: () => void;
  /** Google is the main way in, so it gets the filled style. */
  primary?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Shown on the right instead of acting, e.g. "Coming soon". */
  note?: string;
};

export function ProviderButton({ provider, label, onPress, primary, loading, disabled, note }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const badge = BADGES[provider];
  const inactive = disabled || loading || !!note;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={note ? `${label}, ${note}` : label}
      accessibilityState={{ busy: !!loading, disabled: !!inactive }}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : styles.secondary,
        pressed && styles.pressed,
        (disabled || note) && styles.dimmed,
      ]}>
      {loading ? (
        <ActivityIndicator color={primary ? colors.onAccent : colors.text} />
      ) : (
        <>
          <View style={styles.badge}>
            <AppText variant="label" style={[styles.letter, { color: badge.color }]}>
              {badge.letter}
            </AppText>
          </View>
          <AppText variant="label" color={primary ? 'onAccent' : 'text'} style={styles.label}>
            {label}
          </AppText>
          {note ? (
            <AppText variant="caption" color="textSecondary">
              {note}
            </AppText>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    minHeight: size.control,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  primary: {
    backgroundColor: colors.accentFill,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: border.touch,
    borderColor: colors.border,
  },
  pressed: {
    opacity: faded.pressed,
  },
  dimmed: {
    opacity: faded.off,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: border.hold,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    lineHeight: 18,
  },
  label: {
    flexShrink: 1,
  },
}));
