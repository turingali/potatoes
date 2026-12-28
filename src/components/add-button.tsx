import { Pressable } from 'react-native';

import { border, faded, iconSize, radius, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

/** An empty place at the end of a list of cards. Tapping it adds the next one. */
export function AddButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.add, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name="add" size={iconSize.md} color="accent" />
      <AppText variant="label" color="accent">
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: size.line,
    borderRadius: radius.lg,
    borderWidth: border.touch,
    borderStyle: 'dashed',
    borderColor: colors.accent,
  },
  pressed: {
    backgroundColor: colors.accentSoft,
  },
  disabled: {
    opacity: faded.off,
  },
}));
