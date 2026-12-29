import { Pressable } from 'react-native';

import { faded, spacing, type ColorName } from '@/constants/theme';

import { HandText } from './hand-drawn';

type Props = {
  label: string;
  /** What a screen reader says for it. */
  hint: string;
  onPress: () => void;
  color?: ColorName;
  disabled?: boolean;
};

const SIZE = 27;

/** A handwritten word you tap, like Add across from what it adds to. */
export function HandButton({ label, hint, onPress, color, disabled }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={spacing.sm}
      accessibilityRole="button"
      accessibilityLabel={hint}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => pressed && { opacity: faded.pressed, transform: [{ rotate: '-6deg' }, { scale: 1.1 }] }}>
      <HandText size={SIZE} color={color} maxFontSizeMultiplier={1.2}>
        {label}
      </HandText>
    </Pressable>
  );
}
