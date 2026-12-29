import { Pressable } from 'react-native';

import { faded, spacing } from '@/constants/theme';

import { HandText } from './hand-drawn';

type Props = {
  label: string;
  /** What a screen reader says for it. */
  hint: string;
  onPress: () => void;
};

const SIZE = 27;

/** A handwritten word you tap, across from what it adds to. */
export function HandButton({ label, hint, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={spacing.sm}
      accessibilityRole="button"
      accessibilityLabel={hint}
      style={({ pressed }) => pressed && { opacity: faded.pressed, transform: [{ rotate: '-6deg' }, { scale: 1.1 }] }}>
      <HandText size={SIZE} maxFontSizeMultiplier={1.2}>
        {label}
      </HandText>
    </Pressable>
  );
}
