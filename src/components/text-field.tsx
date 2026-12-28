import { use, useId, type Ref } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { radius, spacing, typography } from '@/constants/theme';
import { ThemeContext, themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Shown inside the field on the right, e.g. "kcal" or "g". */
  suffix?: string;
  error?: string;
  /** Smaller label and padding, for dense rows like the nutrition boxes. */
  compact?: boolean;
  /** Colour dot before the label — ties a field to its macro colour. */
  dotColor?: string;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, suffix, error, compact, dotColor, ref, ...inputProps }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const id = useId();

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
        <AppText variant={compact ? 'caption' : 'label'} color="textSecondary" nativeID={id} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View style={[styles.field, compact && styles.fieldCompact, error ? styles.fieldError : null]}>
        <TextInput
          ref={ref}
          {...inputProps}
          accessibilityLabel={label}
          accessibilityLabelledBy={id}
          keyboardAppearance={use(ThemeContext) === 'dark' ? 'dark' : 'light'}
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, compact && styles.inputCompact]}
        />
        {suffix ? (
          <AppText variant="body" color="textSecondary">
            {suffix}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  wrapper: {
    gap: spacing.xs,
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fieldCompact: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  input: {
    ...typography.body,
    flex: 1,
    color: colors.text,
    paddingVertical: spacing.md,
  },
  inputCompact: {
    paddingVertical: spacing.sm,
    minWidth: 0,
  },
}));
