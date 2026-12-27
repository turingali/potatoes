import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing, type ColorName } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'destructive';

const VARIANTS: Record<Variant, { bg?: ColorName; pressedBg: ColorName; fg: ColorName; border?: ColorName }> = {
  primary: { bg: 'accent', pressedBg: 'accentPressed', fg: 'onAccent' },
  secondary: { bg: 'surface', pressedBg: 'surfaceMuted', fg: 'text', border: 'border' },
  ghost: { pressedBg: 'surfaceMuted', fg: 'accent' },
  danger: { pressedBg: 'dangerSoft', fg: 'danger' },
  /** Filled red: the confirming button of a destructive dialog. */
  destructive: { bg: 'danger', pressedBg: 'dangerPressed', fg: 'onAccent' },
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
  const colors = useColors();
  const v = VARIANTS[variant];
  const inactive = disabled || loading;
  const fill = (name?: ColorName) => (name ? colors[name] : 'transparent');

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
          backgroundColor: fill(pressed ? v.pressedBg : v.bg),
          borderColor: fill(v.border),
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
