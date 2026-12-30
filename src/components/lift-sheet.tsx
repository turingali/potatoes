import { usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { BackHandler, Pressable, View, type ListRenderItem } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useNativeGesture, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { radius, size, spacing, typography } from '@/constants/theme';
import { showTabBar, useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { themedStyles, useChosenTheme, useColors } from '@/lib/theme';

import { SLIDE } from './swipe-pages';
import { useTabBarSpace } from './tab-bar';

type Props<T> = {
  title: string;
  /** Across from the title while the sheet rests. */
  action?: ReactNode;
  /** This screen's path, to know when another one covers it. */
  path: string;
  /** What the sheet slides up over. */
  behind: ReactNode;
  /** What a screen reader says for the handle. */
  handle: { lift: string; lower: string };
  /** Stays at the top of the sheet, above the list. */
  header: ReactNode;
  /** Which list this is. A new one starts from its top. */
  listKey: string;
  data: T[];
  keyExtractor: (item: T) => string;
  renderItem: ListRenderItem<T>;
  empty: ReactElement;
};

/** Points a second. A flick this fast moves the sheet all the way, even if it was short. */
const FLICK = 500;
/** How much of the sheet always shows above the tab bar, however tall the part behind it is. */
const PEEK = 72;

/**
 * A page with a sheet resting under its top part. Swipe up and the sheet fills the page below the
 * title; with its list at the top, swipe down and it drops back. Colours follow the finger.
 */
export function LiftSheet<T>({
  title,
  action,
  path,
  behind,
  handle,
  header,
  listKey,
  data,
  keyExtractor,
  renderItem,
  empty,
}: Props<T>) {
  const colors = useColors();
  const styles = useStyles();
  const theme = useChosenTheme();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const reduceMotion = useReducedMotion();
  const { onTouchStart, onScroll } = useHideTabBarOnScroll();
  const covered = usePathname() !== path;

  const [height, setHeight] = useState(0);
  const [titleBottom, setTitleBottom] = useState(0);
  const [behindHeight, setBehindHeight] = useState(0);
  /** All the way up, so the list scrolls. */
  const [up, setUp] = useState(false);
  /** More up than down. */
  const [mostlyUp, setMostlyUp] = useState(false);

  /** 0 is resting, 1 fills the page. */
  const lift = useSharedValue(0);
  /** How far down the sheet rests from the title. */
  const drop = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const fingerAt = useSharedValue(0);

  const measured = height > 0 && titleBottom > 0 && behindHeight > 0;
  const resting = measured ? Math.min(behindHeight + spacing.lg, height - titleBottom - tabBarSpace - PEEK) : 0;
  // On a short screen, the part behind shrinks to stay clear of the sheet.
  const fit = resting > 0 ? Math.min(1, Math.max(0, resting - spacing.lg) / behindHeight) : 1;
  useEffect(() => {
    if (resting <= 0) return;
    // Months have four to six weeks, so the sheet moves to fit.
    drop.set(drop.get() === 0 || reduceMotion ? resting : withTiming(resting, SLIDE));
  }, [resting, drop, reduceMotion]);

  const settle = useCallback(
    (to: 0 | 1) => {
      if (to === 0) showTabBar();
      lift.set(reduceMotion ? to : withTiming(to, SLIDE));
    },
    [lift, reduceMotion],
  );

  useEffect(() => scrolled.set(0), [listKey, scrolled]);

  // Android's back button lowers the sheet first.
  useEffect(() => {
    if (!up || covered) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      settle(0);
      return true;
    });
    return () => subscription.remove();
  }, [up, covered, settle]);

  useAnimatedReaction(
    () => lift.get() > 0.995,
    (now, before) => {
      if (now !== before) scheduleOnRN(setUp, now);
    },
  );
  useAnimatedReaction(
    () => lift.get() > 0.5,
    (now, before) => {
      if (now !== before) scheduleOnRN(setMostlyUp, now);
    },
  );

  const scroll = useNativeGesture({});
  const drag = usePanGesture({
    activeOffsetY: [-10, 10],
    failOffsetX: [-24, 24],
    simultaneousWith: scroll,
    onActivate: (e) => {
      fingerAt.set(e.translationY);
    },
    onUpdate: (e) => {
      const moved = e.translationY - fingerAt.get();
      fingerAt.set(e.translationY);
      const at = lift.get();
      // While the sheet is up, the list scrolls until it's back at its top.
      if (drop.get() <= 0 || (at === 1 && (moved < 0 || scrolled.get() > 1))) return;
      lift.set(Math.min(1, Math.max(0, at - moved / drop.get())));
    },
    onDeactivate: (e) => {
      const at = lift.get();
      if (at === 0 || at === 1) return;
      const to = Math.abs(e.velocityY) > FLICK ? (e.velocityY < 0 ? 1 : 0) : at > 0.5 ? 1 : 0;
      scheduleOnRN(settle, to);
    },
  });

  const onListScroll = useAnimatedScrollHandler((e) => {
    scrolled.set(e.contentOffset.y);
    scheduleOnRN(onScroll, {
      nativeEvent: { contentOffset: e.contentOffset, contentSize: e.contentSize, layoutMeasurement: e.layoutMeasurement },
    } as Parameters<typeof onScroll>[0]);
  });

  const pageStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(lift.get(), [0, 1], [colors.backdrop, colors.background]),
  }));
  const titleStyle = useAnimatedStyle(() => ({
    color: interpolateColor(lift.get(), [0, 1], [colors.onBackdrop, colors.ink]),
  }));
  const behindStyle = useAnimatedStyle(() => ({
    opacity: interpolate(lift.get(), [0, 0.7], [1, 0], 'clamp'),
    transform: [{ translateY: -spacing.xxl * lift.get() }, { scale: fit }],
  }));
  const actionStyle = useAnimatedStyle(() => ({ opacity: interpolate(lift.get(), [0, 0.7], [1, 0], 'clamp') }));
  const sheetStyle = useAnimatedStyle(() => {
    const corner = radius.xl * (1 - lift.get());
    return {
      transform: [{ translateY: (1 - lift.get()) * drop.get() }],
      borderTopLeftRadius: corner,
      borderTopRightRadius: corner,
    };
  });

  return (
    <GestureHandlerRootView style={styles.fill} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {covered ? null : <StatusBar style={theme === 'dark' || !mostlyUp ? 'light' : 'dark'} />}
      <GestureDetector gesture={drag}>
        <Animated.View style={[styles.fill, pageStyle]}>
          <View
            style={[styles.title, { paddingTop: insets.top + spacing.lg }]}
            onLayout={(e) => setTitleBottom(e.nativeEvent.layout.height)}>
            <Animated.Text accessibilityRole="header" style={[typography.title, styles.name, titleStyle]}>
              {title}
            </Animated.Text>
            {action ? (
              <Animated.View
                style={actionStyle}
                pointerEvents={mostlyUp ? 'none' : 'auto'}
                accessibilityElementsHidden={mostlyUp}
                importantForAccessibility={mostlyUp ? 'no-hide-descendants' : 'auto'}>
                {action}
              </Animated.View>
            ) : null}
          </View>

          <Animated.View
            style={[styles.behind, { top: titleBottom }, behindStyle]}
            pointerEvents={mostlyUp ? 'none' : 'auto'}
            accessibilityElementsHidden={mostlyUp}
            importantForAccessibility={mostlyUp ? 'no-hide-descendants' : 'auto'}
            onLayout={(e) => setBehindHeight(e.nativeEvent.layout.height)}>
            {behind}
          </Animated.View>

          <Animated.View
            style={[styles.sheet, { top: titleBottom, height: height - titleBottom }, sheetStyle, !measured && styles.waiting]}>
            <Pressable
              onPress={() => settle(up ? 0 : 1)}
              accessibilityRole="button"
              accessibilityLabel={up ? handle.lower : handle.lift}
              style={styles.handle}>
              <View style={styles.bar} />
            </Pressable>
            <View style={styles.header}>{header}</View>
            <GestureDetector key={listKey} gesture={scroll}>
              <Animated.FlatList
                data={data}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                ListEmptyComponent={empty}
                scrollEnabled={up}
                bounces={false}
                overScrollMode="never"
                showsVerticalScrollIndicator={up}
                onTouchStart={onTouchStart}
                onScroll={onListScroll}
                scrollEventThrottle={16}
                style={styles.fill}
                contentContainerStyle={[styles.list, { paddingBottom: tabBarSpace }]}
              />
            </GestureDetector>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const useStyles = themedStyles((colors) => ({
  fill: {
    flex: 1,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  name: {
    flexShrink: 1,
  },
  behind: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    transformOrigin: 'top',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  waiting: {
    opacity: 0,
  },
  handle: {
    height: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    width: size.compact,
    height: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  list: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
}));
