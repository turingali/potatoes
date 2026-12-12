import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing, type ColorName } from '@/constants/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'destructive';

const VARIANTS: Record<Variant, { bg: string; pressedBg: string; fg: ColorName; border?: string }> = {
  primary: { bg: colors.accent, pressedBg: colors.accentPressed, fg: 'onAccent' },
  secondary: { bg: colors.surface, pressedBg: colors.surfaceMuted, fg: 'text', border: colors.border },
  ghost: { bg: 'transparent', pressedBg: colors.surfaceMuted, fg: 'accent' },
  danger: { bg: 'transparent', pressedBg: colors.dangerSoft, fg: 'danger' },
  /** Filled red: the confirming button of a destructive dialog. */
  destructive: { bg: colors.danger, pressedBg: '#8F1C13', fg: 'onAccent' },
};

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  compact,
}: Props) {
  const v = VARIANTS[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        {
          backgroundColor: pressed ? v.pressedBg : v.bg,
          borderColor: v.border ?? 'transparent',
          opacity: disabled ? 0.5 : 1,
        },
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={colors[v.fg]} />
        ) : (
          icon && <Icon name={icon} size={18} color={v.fg} />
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
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  compact: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
