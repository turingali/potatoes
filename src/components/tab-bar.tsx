import { useGlobalSearchParams, usePathname } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Children, useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, faded, iconSize, radius, spacing } from '@/constants/theme';
import { showTabBar, tabBarHidden, useKeepTabBarForScreenReaders } from '@/lib/hide-on-scroll';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';

import { Icon, type IconName } from './icon';

const BAR_HEIGHT = 60;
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
 * Wide floating bar: evenly spaced tab icons with a round ＋ in the middle for the current tab's
 * main action. Scrolling down hides it; scrolling up, or going to another screen, tab or day,
 * brings it back. Receives TabList's props via `asChild`; children are the triggers.
 */
export function TabBar({ children }: { children?: ReactNode }) {
  const styles = useStyles();
  const bottom = useBarBottom();
  const tabs = Children.toArray(children);
  const middle = Math.ceil(tabs.length / 2);
  const pathname = usePathname();
  const { date, tab } = useGlobalSearchParams<{ date?: string; tab?: string }>();
  useKeepTabBarForScreenReaders();
  useEffect(showTabBar, [pathname, date, tab]);

  // The bar and the fade above it; also how far down they slide to clear the screen.
  const away = bottom + BAR_HEIGHT + spacing.xl;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: tabBarHidden.get() * away }] }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { bottom }, slide]}>
      <View pointerEvents="none" style={[styles.fade, { bottom: -bottom, height: away }]} />
      <View style={styles.track} accessibilityRole="tablist">
        {tabs.slice(0, middle)}
        <AddButton />
        {tabs.slice(middle)}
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
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      {isFocused ? (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.pill} />
      ) : null}
      <Icon name={icon} size={iconSize.lg} color={isFocused ? 'ink' : 'textSecondary'} />
    </Pressable>
  );
}

/** ＋ does the obvious thing for the tab you're on. */
function AddButton() {
  const styles = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const { date, tab } = useGlobalSearchParams<{ date?: string; tab?: string }>();

  const action = (() => {
    if (pathname.startsWith('/saved')) {
      return tab === 'recipes'
        ? { label: 'New recipe', run: () => router.push('/write-recipe') }
        : { label: 'Create saved meal', run: () => router.push('/saved-meal') };
    }
    if (pathname.startsWith('/tavern')) {
      return { label: 'Post a dish', run: () => router.push('/post-dish') };
    }
    return {
      label: 'Log a meal',
      run: () =>
        router.push({
          pathname: '/log-meal',
          params: {
            // Today follows the day picked in the strip; History logs to today.
            date: pathname === '/' && date ? date : toDayParam(new Date()),
            mealType: mealTypeForTime(new Date()),
          },
        }),
    };
  })();

  return (
    <Pressable
      onPress={action.run}
      accessibilityRole="button"
      accessibilityLabel={action.label}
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
  track: {
    flex: 1,
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PAD,
    height: BAR_HEIGHT,
    padding: PAD,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: border.hold,
    borderColor: colors.border,
  },
  item: {
    flex: 1,
    height: ITEM_HEIGHT,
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
