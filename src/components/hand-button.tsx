import { useRef } from 'react';
import { Pressable } from 'react-native';

import { faded, spacing, type ColorName } from '@/constants/theme';

import { SAME_TAP_MS } from './button';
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
  const tappedAt = useRef(0);
  return (
    <Pressable
      onPress={() => {
        if (Date.now() - tappedAt.current < SAME_TAP_MS) return;
        tappedAt.current = Date.now();
        onPress();
      }}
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
