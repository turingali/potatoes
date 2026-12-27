import { useEffect, useRef } from 'react';
import { AccessibilityInfo, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { makeMutable, withTiming } from 'react-native-reanimated';

/** Smaller moves are a resting thumb, not a scroll. */
const SLOP = 12;
/** This close to the top, the bar always shows. */
const TOP = 48;

/** The tab bar's place: 0 is showing, 1 is hidden below the screen. */
export const tabBarHidden = makeMutable(0);
let hidden = false;
let screenReader = false;

function setHidden(next: boolean) {
  if (next === hidden || (next && screenReader)) return;
  hidden = next;
  tabBarHidden.set(withTiming(next ? 1 : 0, { duration: 220 }));
}

/**
 * The list last touched. Only it moves the bar: a list left coasting on a page you've swiped or
 * tapped away from must not hide the bar on the new one.
 */
let touched: object | null = null;

function touch(list: object) {
  touched = list;
}

/** For when you go somewhere else: shows the bar until a list there is scrolled. */
export function showTabBar() {
  touched = null;
  setHidden(false);
}

/** Someone using a screen reader can't scroll the bar back into view by feel, so it stays put. */
export function useKeepTabBarForScreenReaders() {
  useEffect(() => {
    const update = (on: boolean) => {
      screenReader = on;
      if (on) setHidden(false);
    };
    AccessibilityInfo.isScreenReaderEnabled().then(update, () => {});
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', update);
    return () => subscription.remove();
  }, []);
}

/** Spread on a tab's scrolling list: scrolling down hides the tab bar, scrolling up brings it back. */
export function useHideTabBarOnScroll() {
  const turnedAt = useRef(0);
  return {
    scrollEventThrottle: 16,
    onTouchStart: () => touch(turnedAt),
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (touched !== turnedAt) return;
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      // Leave out the bounce past either end on iOS, which would read as a change of direction.
      const end = Math.max(0, contentSize.height - layoutMeasurement.height);
      const y = Math.min(Math.max(contentOffset.y, 0), end);
      const moved = y - turnedAt.current;
      if (y > TOP && Math.abs(moved) < SLOP) return;
      turnedAt.current = y;
      setHidden(y > TOP && moved > 0);
    },
  };
}
