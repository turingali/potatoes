import { Pressable } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Sketch, type SketchName } from '@/components/hand-drawn';
import { radius, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

type Props = {
  picture: SketchName;
  label: string;
  on: boolean;
  onPress: () => void;
};

/** A choice as a small picture: faint while off, lit up while on. It hops when tapped. */
export function Sticker({ picture, label, on, onPress }: Props) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const hop = useSharedValue(1);

  // Crouch, jump, land, settle, like the foods in a recipe.
  const move = useAnimatedStyle(() => {
    const air = Math.min(1, Math.max(0, (hop.get() - 0.2) / 0.55));
    const stretch = interpolate(hop.get(), [0, 0.2, 0.35, 0.7, 0.8, 1], [1, 0.8, 1.1, 1.05, 0.84, 1]);
    return { transform: [{ translateY: -32 * air * (1 - air) }, { scaleX: 2 - stretch }, { scaleY: stretch }] };
  });

  return (
    <Pressable
      onPress={() => {
        if (!reduceMotion) {
          hop.set(0);
          hop.set(withTiming(1, { duration: 420 }));
        }
        onPress();
      }}
      hitSlop={spacing.xs}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      style={[styles.sticker, on && styles.on]}>
      <Animated.View style={[styles.picture, move]}>
        <Sketch name={picture} size={28} faded={!on} />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  sticker: {
    width: size.compact,
    height: size.compact,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  on: {
    backgroundColor: colors.accentSoft,
  },
  picture: {
    transformOrigin: 'bottom',
  },
}));
