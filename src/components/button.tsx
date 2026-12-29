import { useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { border, faded, iconSize, radius, size, spacing, type ColorName } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<Variant, { bg?: ColorName; pressedBg: ColorName; fg: ColorName; border?: ColorName }> = {
  primary: { bg: 'accentFill', pressedBg: 'accentFillPressed', fg: 'onAccent' },
  secondary: { bg: 'surface', pressedBg: 'surfaceMuted', fg: 'ink', border: 'border' },
  ghost: { pressedBg: 'surfaceMuted', fg: 'accent' },
};

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  /** A pill over the page instead of a button in it. */
  floating?: boolean;
};

/** A second tap this soon after the first is the same tap, so nothing is saved or deleted twice. */
export const SAME_TAP_MS = 400;

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  compact,
  floating,
}: Props) {
  const colors = useColors();
  const tappedAt = useRef(0);
  const v = VARIANTS[variant];
  const inactive = disabled || loading;
  const fill = (name?: ColorName) => (name ? colors[name] : 'transparent');

  return (
    <Pressable
      onPress={() => {
        if (Date.now() - tappedAt.current < SAME_TAP_MS) return;
        tappedAt.current = Date.now();
        onPress();
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        floating && [styles.floating, { boxShadow: `0px 6px 16px ${colors.shadow}4D` }],
        {
          backgroundColor: fill(pressed ? v.pressedBg : v.bg),
          borderColor: fill(v.border),
          opacity: disabled ? faded.off : 1,
        },
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={colors[v.fg]} />
        ) : (
          icon && <Icon name={icon} size={iconSize.md} color={v.fg} />
        )}
        <AppText variant="label" color={v.fg}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: size.control,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: border.touch,
    justifyContent: 'center',
  },
  compact: {
    minHeight: size.compact,
    paddingHorizontal: spacing.md,
  },
  floating: {
    minHeight: size.line,
    paddingHorizontal: spacing.xxl,
    borderRadius: radius.pill,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
