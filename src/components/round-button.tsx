import { Pressable } from 'react-native';

import { faded, iconSize, radius, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { Icon, type IconName } from './icon';

type Props = {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

/** A small round button for one plain action: close, share, remove, one more, one less. */
export function RoundButton({ icon, label, onPress, disabled }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={spacing.xs}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name={icon} size={iconSize.md} color="textSecondary" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  button: {
    width: size.compact,
    height: size.compact,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  pressed: {
    backgroundColor: colors.border,
  },
  disabled: {
    opacity: faded.off,
  },
}));
