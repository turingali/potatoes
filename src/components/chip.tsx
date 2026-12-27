import { Pressable } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

type Props = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
};

/** Selectable pill used for meal type, units and quick amounts. */
export function Chip({ label, selected, onPress, accessibilityLabel }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : pressed && styles.pressed,
      ]}>
      <AppText variant="label" color={selected ? 'accentPressed' : 'textSecondary'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  chip: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  selected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
}));
