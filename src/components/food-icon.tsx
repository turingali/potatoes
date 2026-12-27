import { useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { FOOD_SPRITES } from '@/lib/food-sprites';
import { ingredientSprite } from '@/lib/ingredient-sprite';
import { useColors } from '@/lib/theme';

const SIZE = 36;
/** Width every icon takes up in a row. */
export const FOOD_ICON_WIDTH = 38;

/** Hand-drawn picture of an ingredient. Hops when it's ticked or unticked (not under Reduce Motion). */
export function FoodIcon({ name, checked = false }: { name: string; checked?: boolean }) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const hop = useSharedValue(0);
  const was = useRef(checked);

  useEffect(() => {
    if (was.current === checked) return;
    was.current = checked;
    if (reduceMotion) return;
    hop.value = 0;
    hop.value = withTiming(1, { duration: 420, easing: Easing.linear });
  }, [checked, hop, reduceMotion]);

  // Crouch, jump, land, settle. Starts and ends at rest.
  const style = useAnimatedStyle(() => {
    const air = Math.min(1, Math.max(0, (hop.value - 0.2) / 0.55));
    const stretch = interpolate(hop.value, [0, 0.2, 0.35, 0.7, 0.8, 1], [1, 0.8, 1.1, 1.05, 0.84, 1]);
    return {
      transform: [{ translateY: -32 * air * (1 - air) }, { scaleX: 2 - stretch }, { scaleY: stretch }],
    };
  });

  return (
    <View style={styles.box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.sprite, checked && styles.checked, style]}>
        <Image
          source={{ uri: FOOD_SPRITES[ingredientSprite(name)] }}
          style={styles.image}
          tintColor={colors.accent}
          fadeDuration={0}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: FOOD_ICON_WIDTH,
    alignItems: 'center',
  },
  sprite: {
    transformOrigin: 'bottom',
  },
  image: {
    width: SIZE,
    height: SIZE,
  },
  checked: {
    opacity: 0.45,
  },
});
