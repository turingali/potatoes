import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

type Props = {
  children: ReactNode[];
  /** The page to show. Changing it slides there. */
  index: number;
  /** Called when a swipe settles on another page. */
  onIndexChange: (index: number) => void;
  /** Where the pages are right now, counted in pages: 0.5 is halfway between the first two. */
  position: SharedValue<number>;
};

/** Quick off the mark, then easing into place. */
export const SLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };
/** Points a second. A flick this fast changes page even if it was short. */
const FLICK = 500;

/**
 * Full-width pages side by side: swipe between them, or change `index`. A swipe has to start out
 * sideways; once a touch moves up or down it belongs to the page's own scrolling, so a slanted
 * scroll never changes page.
 */
export function SwipePages({ children, index, onIndexChange, position }: Props) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const grabbedAt = useSharedValue(0);
  const last = children.length - 1;

  useEffect(() => {
    position.set(reduceMotion ? index : withTiming(index, SLIDE));
  }, [index, reduceMotion, position]);

  const swipe = usePanGesture({
    activeOffsetX: [-24, 24],
    failOffsetY: [-10, 10],
    onActivate: (e) => {
      grabbedAt.set(position.get() * width + e.translationX);
    },
    onUpdate: (e) => {
      position.set(Math.min(last, Math.max(0, (grabbedAt.get() - e.translationX) / width)));
    },
    onDeactivate: (e) => {
      const flick = Math.abs(e.velocityX) > FLICK ? -Math.sign(e.velocityX) : 0;
      const nearest = Math.round(position.get());
      const next = Math.min(last, Math.max(0, flick ? index + flick : nearest));
      position.set(reduceMotion ? next : withTiming(next, SLIDE));
      if (next !== index) scheduleOnRN(onIndexChange, next);
    },
  });

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -position.get() * width }] }));

  return (
    <GestureHandlerRootView style={styles.window} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={swipe}>
        <Animated.View style={[styles.row, { width: width * children.length }, row]}>
          {children.map((child, i) => (
            <View
              key={i}
              style={{ width }}
              accessibilityElementsHidden={i !== index}
              importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
              {width ? child : null}
            </View>
          ))}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  window: {
    flex: 1,
    overflow: 'hidden',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
});
