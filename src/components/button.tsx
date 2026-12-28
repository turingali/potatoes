import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { border, faded, iconSize, radius, size, spacing, type ColorName } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Sketch, type SketchName } from './hand-drawn';
import { Icon, type IconName } from './icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'soft';

const VARIANTS: Record<Variant, { bg?: ColorName; pressedBg: ColorName; fg: ColorName; border?: ColorName }> = {
  primary: { bg: 'accentFill', pressedBg: 'accentFillPressed', fg: 'onAccent' },
  secondary: { bg: 'surface', pressedBg: 'surfaceMuted', fg: 'ink', border: 'border' },
  ghost: { pressedBg: 'surfaceMuted', fg: 'accent' },
  soft: { bg: 'accentSoft', pressedBg: 'surfaceMuted', fg: 'accent', border: 'accent' },
};

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  /** A pixel picture in place of the icon. */
  picture?: SketchName;
  /** Fully round ends. */
  pill?: boolean;
  accessibilityLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  picture,
  pill,
  accessibilityLabel,
  loading,
  disabled,
  compact,
}: Props) {
  const colors = useColors();
  const v = VARIANTS[variant];
  const inactive = disabled || loading;
  const fill = (name?: ColorName) => (name ? colors[name] : 'transparent');

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      hitSlop={compact ? spacing.xs : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        pill && styles.pill,
        {
          backgroundColor: fill(pressed ? v.pressedBg : v.bg),
          borderColor: fill(v.border),
          opacity: disabled ? faded.off : 1,
        },
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={colors[v.fg]} />
        ) : picture ? (
          <Sketch name={picture} size={28} />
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
  pill: {
    borderRadius: radius.pill,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
