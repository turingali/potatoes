import { useGlobalSearchParams, usePathname } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Children, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, faded, iconSize, radius, spacing } from '@/constants/theme';
import {
  messageShown,
  showTabBar,
  tabBarHidden,
  useKeepTabBarForScreenReaders,
  useRoomForMessage,
  useSqueezed,
  useTabBarHidden,
} from '@/lib/hide-on-scroll';
import { useJustLogged } from '@/lib/log-again';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';

import { Icon, type IconName } from './icon';
import { JustLogged } from './just-logged';

const BAR_HEIGHT = 60;
/** Between the tabs and a message, above or beside them. */
const GAP = spacing.sm;
const MAX_WIDTH = 480;
/** Space between the bar's edge and the pill or ＋ inside it. */
const PAD = 5;
const ITEM_HEIGHT = BAR_HEIGHT - PAD * 2;

function useBarBottom() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, spacing.md) + spacing.sm;
}

/** Bottom padding a scrolling tab screen needs so its last row clears the floating bar. */
export function useTabBarSpace() {
  return useBarBottom() + BAR_HEIGHT + spacing.xl;
}

/**
 * Wide floating bar: evenly spaced tab icons with a round ＋ in the middle that logs a meal.
 * Scrolling down hides it; scrolling up, or going to another screen, tab or day, brings it back.
 * While there's a message, it squeezes into a circle instead and the message moves in beside it.
 * Receives TabList's props via `asChild`; children are the triggers.
 */
export function TabBar({ children }: { children?: ReactNode }) {
  const styles = useStyles();
  const bottom = useBarBottom();
  const width = Math.min(useWindowDimensions().width - spacing.lg * 2, MAX_WIDTH);
  const tabs = Children.toArray(children) as ReactElement<{ href?: string }>[];
  const middle = Math.ceil(tabs.length / 2);
  const pathname = usePathname();
  const { date, tab } = useGlobalSearchParams<{ date?: string; tab?: string }>();
  useKeepTabBarForScreenReaders();
  useEffect(showTabBar, [pathname, date, tab]);
  const logged = useJustLogged();
  useRoomForMessage(!!logged);
  const squeezed = useSqueezed();
  const isCircle = useTabBarHidden() && !!logged;

  // How far the open tab's icon is from the middle of the circle.
  const inside = width - border.hold * 2;
  const step = (inside - PAD * 2 - ITEM_HEIGHT - PAD * tabs.length) / tabs.length + PAD;
  // A page opened over the tabs matches none of them; the last one stays.
  const [open, setOpen] = useState(0);
  const matched = tabs.findIndex((t) => t.props.href === pathname);
  if (matched >= 0 && matched !== open) setOpen(matched);
  const center = PAD + step * open + (step - PAD) / 2 + (open >= middle ? ITEM_HEIGHT + PAD : 0);
  const toMiddle = BAR_HEIGHT / 2 - border.hold - center;

  // The bar and the fade above it; also how far down they slide to clear the screen.
  const away = bottom + BAR_HEIGHT + spacing.xl;
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: tabBarHidden.get() * (1 - messageShown.get()) * away }],
  }));
  const squeeze = useAnimatedStyle(() => ({ width: width - (width - BAR_HEIGHT) * squeezed.get() }));
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: toMiddle * squeezed.get() }] }));
  const fadeOut = useAnimatedStyle(() => ({ opacity: 1 - squeezed.get() }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { bottom }, slide]}>
      <View pointerEvents="none" style={[styles.fade, { bottom: -bottom, height: away }]} />
      {/* Tall enough for the message above the tabs: Android ignores touches outside a parent. */}
      <View pointerEvents="box-none" style={[styles.stage, { width }]}>
        <Animated.View style={[styles.track, squeeze]}>
          <Animated.View style={[styles.row, { width: inside }, row]} accessibilityRole="tablist">
            {tabs.slice(0, middle)}
            <Animated.View style={fadeOut}>
              <AddButton />
            </Animated.View>
            {tabs.slice(middle)}
          </Animated.View>
          {isCircle ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={showTabBar}
              accessibilityRole="button"
              accessibilityLabel="Show the tabs"
            />
          ) : null}
        </Animated.View>
        <JustLogged logged={logged} width={width} height={BAR_HEIGHT} gap={GAP} />
      </View>
    </Animated.View>
  );
}

type TabButtonProps = TabTriggerSlotProps & { icon: IconName; label: string };

/** An icon, on a soft pill while its tab is open. The label is only read out. */
export function TabButton({
  icon,
  label,
  isFocused,
  style: _style,
  ref: _ref,
  ...props
}: TabButtonProps) {
  const styles = useStyles();
  const squeezed = useSqueezed();
  // In the circle only the open tab's icon is left.
  const others = useAnimatedStyle(() => ({ opacity: isFocused ? 1 : 1 - squeezed.get() }));
  const pill = useAnimatedStyle(() => ({ opacity: 1 - squeezed.get() }));
  return (
    <Animated.View style={[styles.slot, others]}>
      <Pressable
        {...props}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!isFocused }}
        style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
        {isFocused ? (
          <Animated.View style={[StyleSheet.absoluteFill, pill]}>
            <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.pill} />
          </Animated.View>
        ) : null}
        <Icon name={icon} size={iconSize.lg} color={isFocused ? 'ink' : 'textSecondary'} />
      </Pressable>
    </Animated.View>
  );
}

/** ＋ always logs a meal, whichever tab you're on. */
function AddButton() {
  const styles = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const { date } = useGlobalSearchParams<{ date?: string }>();

  const log = () =>
    router.push({
      pathname: '/log-meal',
      params: {
        // Today follows the day picked in the strip; the other tabs log to today.
        date: pathname === '/' && date ? date : toDayParam(new Date()),
        mealType: mealTypeForTime(new Date()),
      },
    });

  return (
    <Pressable
      onPress={log}
      accessibilityRole="button"
      accessibilityLabel="Log a meal"
      style={({ pressed }) => [styles.add, pressed && styles.addPressed]}>
      <Icon name="add" size={iconSize.lg} color="onAccent" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  // The page fades out before it reaches the bar, so nothing shows behind or below it.
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundImage: `linear-gradient(to bottom, ${colors.background}00 0px, ${colors.background} ${spacing.xl}px)`,
  },
  stage: {
    height: BAR_HEIGHT * 2 + GAP,
    justifyContent: 'flex-end',
  },
  track: {
    height: BAR_HEIGHT,
    overflow: 'hidden',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: border.hold,
    borderColor: colors.border,
  },
  row: {
    height: BAR_HEIGHT - border.hold * 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PAD,
    paddingHorizontal: PAD,
  },
  slot: {
    flex: 1,
    height: ITEM_HEIGHT,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    opacity: faded.pressed,
  },
  add: {
    width: ITEM_HEIGHT,
    height: ITEM_HEIGHT,
    borderRadius: ITEM_HEIGHT / 2,
    backgroundColor: colors.accentFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPressed: {
    backgroundColor: colors.accentFillPressed,
  },
}));
