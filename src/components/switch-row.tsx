import { StyleSheet, Switch, View } from 'react-native';

import { size, spacing } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';

type Props = {
  label: string;
  description: string;
  value: boolean;
  onChange: (on: boolean) => void;
  accessibilityLabel?: string;
};

/** A setting with a short explanation and an on/off switch. */
export function SwitchRow({ label, description, value, onChange, accessibilityLabel = label }: Props) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="caption" color="textSecondary">
          {description}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={accessibilityLabel}
        trackColor={{ true: colors.accentFill, false: colors.border }}
        thumbColor={colors.onAccent}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: size.control,
  },
  text: {
    flex: 1,
  },
});
