import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { spacing } from '@/constants/theme';
import { formatServings } from '@/lib/recipes';
import { themedStyles } from '@/lib/theme';

export function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const styles = useStyles();
  const step = (d: number) => onChange(Math.min(100, Math.max(1, Math.round(value) + d)));
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={`Ingredients for ${formatServings(value)}`}>
      <StepButton icon="minus" label="Fewer servings" onPress={() => step(-1)} disabled={value <= 1} />
      <AppText variant="label" tabular style={styles.stepperValue}>
        {formatServings(value)}
      </AppText>
      <StepButton icon="add" label="More servings" onPress={() => step(1)} disabled={value >= 100} />
    </View>
  );
}

function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'minus' | 'add';
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name={icon} size={14} color="text" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperValue: {
    minWidth: 82,
    textAlign: 'center',
  },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: 0.4,
  },
}));
