import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { RoundButton } from '@/components/round-button';
import { spacing } from '@/constants/theme';
import { formatServings } from '@/lib/recipes';
import { themedStyles } from '@/lib/theme';

export function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const styles = useStyles();
  const step = (d: number) => onChange(Math.min(100, Math.max(1, Math.round(value) + d)));
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={`Ingredients for ${formatServings(value)}`}>
      <RoundButton icon="minus" label="Fewer servings" onPress={() => step(-1)} disabled={value <= 1} />
      <AppText variant="label" tabular style={styles.stepperValue}>
        {formatServings(value)}
      </AppText>
      <RoundButton icon="add" label="More servings" onPress={() => step(1)} disabled={value >= 100} />
    </View>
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
}));
