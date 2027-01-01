import { use, useId, type ReactNode, type Ref } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { border, radius, size, spacing, typography } from '@/constants/theme';
import { ThemeContext, themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  leading?: ReactNode;
  hideLabel?: boolean;
  centeredLine?: boolean;
  /** Shown inside the field on the right, e.g. "kcal" or "g". */
  suffix?: string;
  error?: string;
  /** Smaller label and padding, for dense rows like the nutrition boxes. */
  compact?: boolean;
  /** Colour dot before the label — ties a field to its macro colour. */
  dotColor?: string;
  /** A page to write on. Use with `multiline`. */
  tall?: boolean;
  /** Takes an equal share of a row. */
  grow?: boolean;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, leading, hideLabel, centeredLine, suffix, error, compact, dotColor, tall, grow, ref, ...inputProps }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const id = useId();

  return (
    <View style={[styles.wrapper, grow && styles.grow]}>
      {!hideLabel && (
        <View style={styles.labelRow}>
          {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
          <AppText variant={compact ? 'caption' : 'label'} color="textSecondary" nativeID={id} numberOfLines={1}>
            {label}
          </AppText>
        </View>
      )}
      <View style={[centeredLine ? styles.line : styles.field, compact && styles.fieldCompact, tall && styles.fieldTall, error ? styles.fieldError : null]}>
        {leading}
        <TextInput
          ref={ref}
          {...inputProps}
          accessibilityLabel={label}
          accessibilityLabelledBy={hideLabel ? undefined : id}
          keyboardAppearance={use(ThemeContext) === 'dark' ? 'dark' : 'light'}
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, centeredLine && styles.centered, compact && styles.inputCompact, tall && styles.inputTall]}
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
  },
  grow: {
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  field: {
    minHeight: size.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: border.touch,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  line: {
    minHeight: size.control,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: border.touch,
    borderBottomColor: colors.border,
  },
  centered: {
    ...typography.heading,
    textAlign: 'center',
    color: colors.accentPressed,
  },
  fieldCompact: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  fieldTall: {
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
  },
  inputTall: {
    minHeight: 260,
    textAlignVertical: 'top',
    paddingVertical: spacing.lg,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  input: {
    ...typography.body,
    flex: 1,
    minWidth: 0,
    color: colors.text,
    paddingVertical: spacing.md,
  },
  inputCompact: {
    paddingVertical: spacing.sm,
  },
}));
