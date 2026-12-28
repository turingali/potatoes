import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

const DOTS = Array.from({ length: 7 }, (_, i) => (i / 7) * Math.PI * 2 - Math.PI / 2);
const DOT_COLORS = ['#F5C93A', '#D81B52', '#3F5BD9', '#749C34', '#D07A22', '#8FA2FF', '#FF6B94'];

/** A ring that opens up behind something, then dots flying out of it. */
export function Burst({ progress, size, color }: { progress: SharedValue<number>; size: number; color: string }) {
  const ring = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p > 0 && p < 0.55 ? 1 : 0,
      borderWidth: interpolate(p, [0, 0.2, 0.55], [size * 0.8, size * 0.5, 0], 'clamp'),
      transform: [{ scale: interpolate(p, [0, 0.45], [0.1, 1], 'clamp') }],
    };
  });
  const across = size * 1.7;
  const inset = (size - across) / 2;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View
        style={[styles.ring, { width: across, height: across, left: inset, top: inset, borderRadius: across / 2, borderColor: color }, ring]}
      />
      {DOTS.map((angle, i) => (
        <Dot key={angle} progress={progress} angle={angle} color={DOT_COLORS[i]} size={size} />
      ))}
    </View>
  );
}

function Dot({ progress, angle, color, size }: { progress: SharedValue<number>; angle: number; color: string; size: number }) {
  const fly = useAnimatedStyle(() => {
    const p = progress.get();
    const reach = interpolate(p, [0.25, 1], [size * 0.6, size * 1.15], 'clamp');
    return {
      opacity: p < 0.25 ? 0 : interpolate(p, [0.25, 0.7, 1], [1, 1, 0], 'clamp'),
      transform: [
        { translateX: Math.cos(angle) * reach },
        { translateY: Math.sin(angle) * reach },
        { scale: interpolate(p, [0.25, 0.5, 1], [0.6, 1, 0.2], 'clamp') },
      ],
    };
  });
  return <Animated.View style={[styles.dot, { left: size / 2 - 2, top: size / 2 - 2, backgroundColor: color }, fly]} />;
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
  },
  dot: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
