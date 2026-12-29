import { Pressable } from 'react-native';

import { border, iconSize, radius, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type Props = {
  label: string;
  icon?: IconName;
  selected?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
};

/** Selectable pill used for meal type, units and quick amounts. */
export function Chip({ label, icon, selected, onPress, accessibilityLabel }: Props) {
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
        icon && styles.withIcon,
        selected ? styles.selected : pressed && styles.pressed,
      ]}>
      {icon ? <Icon name={icon} size={iconSize.sm} color={selected ? 'accentPressed' : 'textSecondary'} /> : null}
      <AppText variant="label" color={selected ? 'accentPressed' : 'textSecondary'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.compact,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: border.touch,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  withIcon: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  selected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
}));
