import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { faded, fonts, spacing } from '@/constants/theme';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { HandText } from './hand-drawn';

/** `hint` is what a screen reader says for it. */
type HandAction = { label: string; hint: string; onPress: () => void };

export type HandTab<K extends string> = {
  key: K;
  label: string;
  count?: number;
  /** A handwritten word across from the titles, there only while this tab is open. */
  action?: HandAction;
};

type Props<K extends string> = {
  tabs: HandTab<K>[];
  selected: K;
  onSelect: (key: K) => void;
  /** Where the pages under the tabs are, so the titles move with your finger. See SwipePages. */
  position: SharedValue<number>;
};

const OPEN = 40;
/** The size of a closed tab's title, next to the open one. */
const CLOSED_SCALE = 27 / OPEN;

/** 1 when this tab is open, 0 when another is, and in between while sliding. */
const openness = (position: number, index: number) => {
  'worklet';
  return Math.max(0, 1 - Math.abs(position - index));
};

/** How much narrower a title is than when it's open. */
const shrunkBy = (width: number, open: number) => {
  'worklet';
  return width * (1 - CLOSED_SCALE) * (1 - open);
};

/**
 * Page titles you can switch between, in handwriting. The open one is bigger, with a marker line
 * under it. Only transforms change during a slide, so nothing is laid out again.
 */
export function HandTabs<K extends string>({ tabs, selected, onSelect, position }: Props<K>) {
  /** How wide each title is when open. */
  const [widths, setWidths] = useState<number[]>([]);
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {tabs.map((tab, index) => (
        <Tab
          key={tab.key}
          tab={tab}
          index={index}
          selected={tab.key === selected}
          onPress={() => onSelect(tab.key)}
          position={position}
          widths={widths}
          onMeasure={(width) => setWidths((all) => Object.assign([...all], { [index]: width }))}
        />
      ))}
      {tabs.map((tab, index) =>
        tab.action ? (
          <Action key={tab.key} index={index} selected={tab.key === selected} position={position} action={tab.action} />
        ) : null,
      )}
    </View>
  );
}

type ActionProps = { index: number; selected: boolean; position: SharedValue<number>; action: HandAction };

/** Slides in from the edge along with its tab's page. */
function Action({ index, selected, position, action }: ActionProps) {
  const slide = useAnimatedStyle(() => {
    const open = openness(position.get(), index);
    return { opacity: open, transform: [{ translateX: 48 * (1 - open) }] };
  });
  return (
    <Animated.View
      style={[styles.action, slide]}
      pointerEvents={selected ? 'auto' : 'none'}
      accessibilityElementsHidden={!selected}
      importantForAccessibility={selected ? 'auto' : 'no-hide-descendants'}>
      <Pressable
        onPress={action.onPress}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={action.hint}
        style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
        <HandText size={OPEN * CLOSED_SCALE} maxFontSizeMultiplier={1.2} style={styles.actionLabel}>
          {action.label}
        </HandText>
      </Pressable>
    </Animated.View>
  );
}

type TabProps = {
  tab: HandTab<string>;
  index: number;
  selected: boolean;
  onPress: () => void;
  position: SharedValue<number>;
  widths: number[];
  onMeasure: (width: number) => void;
};

function Tab({ tab: { label, count }, index, selected, onPress, position, widths, onMeasure }: TabProps) {
  const colors = useColors();
  const open = useDerivedValue(() => openness(position.get(), index));
  // Closes the gaps left by the smaller titles before this one.
  const place = useAnimatedStyle(() => {
    let left = 0;
    for (let i = 0; i < index; i++) left += shrunkBy(widths[i] ?? 0, openness(position.get(), i));
    return { transform: [{ translateX: -left }] };
  });
  const title = useAnimatedStyle(() => ({
    color: interpolateColor(open.get(), [0, 1], [colors.textTertiary, colors.ink]),
    transform: [{ scale: CLOSED_SCALE + (1 - CLOSED_SCALE) * open.get() }],
  }));
  const counter = useAnimatedStyle(() => ({
    transform: [
      { translateX: -shrunkBy(widths[index] ?? 0, open.get()) },
      { translateY: 4 * (1 - open.get()) },
    ],
  }));

  return (
    <Animated.View style={[styles.place, place]}>
      <Pressable
        onPress={onPress}
        hitSlop={8}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={count == null ? label : `${label}, ${count}`}
        style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
        <Animated.Text
          maxFontSizeMultiplier={1.2}
          onLayout={(e) => onMeasure(e.nativeEvent.layout.width)}
          style={[styles.title, title]}>
          {label}
        </Animated.Text>
        {count == null ? null : (
          <Animated.View style={[styles.count, counter]}>
            <AppText variant="caption" color="textSecondary">
              {count}
            </AppText>
          </Animated.View>
        )}
        <Marker drawn={open} />
      </Pressable>
    </Animated.View>
  );
}

/** A marker line that draws itself from left to right, once. */
export function MarkerLine() {
  const drawn = useSharedValue(useReducedMotion() ? 1 : 0);
  useEffect(() => {
    drawn.set(withTiming(1, { duration: 260 }));
  }, [drawn]);
  return <Marker drawn={drawn} />;
}

/** The marker line, drawn from the left as far as `drawn` (0 to 1). */
function Marker({ drawn }: { drawn: SharedValue<number> }) {
  const [width, setWidth] = useState(0);
  const reveal = useAnimatedStyle(() => ({ width: width * drawn.get() }));
  return (
    <View style={styles.line} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="none">
      <Animated.View style={[styles.reveal, reveal]}>
        <Image
          source={require('@/assets/marker-line.png')}
          style={{ width, height: LINE }}
          resizeMode="stretch"
          fadeDuration={0}
          accessible={false}
        />
      </Animated.View>
    </View>
  );
}

const LINE = 9;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xl,
    height: 68,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  place: {
    flexShrink: 0,
  },
  action: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.sm,
  },
  actionLabel: {
    lineHeight: 50 * CLOSED_SCALE,
  },
  tab: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingBottom: LINE,
  },
  title: {
    fontFamily: fonts.hand,
    fontSize: OPEN,
    lineHeight: 50,
    transformOrigin: 'left bottom',
  },
  count: {
    marginBottom: 10,
  },
  line: {
    position: 'absolute',
    left: -3,
    right: -3,
    bottom: 0,
    height: LINE,
  },
  reveal: {
    height: LINE,
    overflow: 'hidden',
  },
  pressed: {
    opacity: faded.pressed,
  },
});
