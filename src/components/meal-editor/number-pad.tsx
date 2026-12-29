import { Pressable, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { faded, iconSize, radius, size, spacing } from '@/constants/theme';
import type { PadKey } from '@/lib/number-pad';
import { themedStyles } from '@/lib/theme';

const ROWS: PadKey[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'delete'],
];
const LABELS: Partial<Record<PadKey, string>> = { '.': 'Decimal point', delete: 'Delete' };
/** Screens shorter than this get shorter keys, so the sheet still fits. */
const SHORT_SCREEN = 700;

type Props = {
  onKey: (key: PadKey) => void;
  /** Holding delete. */
  onClear: () => void;
  decimals: boolean;
};

export function NumberPad({ onKey, onClear, decimals }: Props) {
  const styles = useStyles();
  const height = useWindowDimensions().height < SHORT_SCREEN ? size.compact : size.line;
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((key) => {
            const off = key === '.' && !decimals;
            return (
              <Pressable
                key={key}
                onPress={() => onKey(key)}
                onLongPress={key === 'delete' ? onClear : undefined}
                disabled={off}
                accessibilityRole="button"
                accessibilityLabel={LABELS[key] ?? key}
                accessibilityHint={key === 'delete' ? 'Hold to clear the number' : undefined}
                accessibilityState={{ disabled: off }}
                style={({ pressed }) => [styles.key, { height }, pressed && styles.pressed, off && styles.off]}>
                {key === 'delete' ? (
                  <Icon name="backspace" size={iconSize.lg} color="text" />
                ) : (
                  <AppText variant="heading" style={styles.digit} maxFontSizeMultiplier={1.2}>
                    {key}
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  pad: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  key: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  digit: {
    fontSize: 22,
    lineHeight: 28,
  },
  pressed: {
    backgroundColor: colors.border,
  },
  off: {
    opacity: faded.off,
  },
}));
