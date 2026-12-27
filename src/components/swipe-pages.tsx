import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

type Props = {
  children: ReactNode[];
  /** The page to show. Changing it slides there. */
  index: number;
  /** Called as soon as a swipe crosses the middle of a page. */
  onIndexChange: (index: number) => void;
};

/** Full-width pages side by side: swipe between them, or change `index`. */
export function SwipePages({ children, index, onIndexChange }: Props) {
  const reduceMotion = useReducedMotion();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  /** The page being shown, or slid to after `index` changed. */
  const page = useRef(0);
  const sliding = useRef(false);

  useEffect(() => {
    if (!width || page.current === index) return;
    page.current = index;
    sliding.current = !reduceMotion;
    scroller.current?.scrollTo({ x: index * width, animated: !reduceMotion });
  }, [index, width, reduceMotion]);

  return (
    <View style={styles.flex} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          sliding.current = false;
        }}
        onScroll={(e) => {
          if (!width) return;
          const x = e.nativeEvent.contentOffset.x;
          // A slide started by `index` passes the other page first; only its end counts.
          if (sliding.current) {
            if (Math.abs(x - page.current * width) < 1) sliding.current = false;
            return;
          }
          const next = Math.round(x / width);
          if (next === page.current) return;
          page.current = next;
          onIndexChange(next);
        }}>
        {children.map((child, i) => (
          <View
            key={i}
            style={{ width }}
            accessibilityElementsHidden={i !== index}
            importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
            {width ? child : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
