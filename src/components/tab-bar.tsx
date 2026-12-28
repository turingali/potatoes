import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Children, useEffect, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/constants/theme';
import { showTabBar, tabBarHidden, useKeepTabBarForScreenReaders } from '@/lib/hide-on-scroll';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { CookieShape } from './cookie-shape';
import { Icon, type IconName } from './icon';

const BAR_HEIGHT = 60;
function useItemSize() {
  return Math.max(44, Math.min(58, Math.floor((useWindowDimensions().width - 44) / 6)));
}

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

export function TabButton({
  icon,
  label,
  isFocused,
  style: _style,
  ref: _ref,
  ...props
}: TabButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const size = useItemSize();
  const symbol = <Icon name={icon} size={22} color={isFocused ? 'onAccent' : 'text'} />;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [isFocused && styles.pill, { height: size }, pressed && styles.pressed]}>
      {isFocused ? (
        <>
          {symbol}
          <AppText color="onAccent" variant="label" adjustsFontSizeToFit numberOfLines={1} style={styles.label}>
            {label}
          </AppText>
        </>
      ) : (
        <CookieShape size={size} color={colors.accentSoft} kind={icon === 'bookmark' ? 'clover' : 'scallop'}>
          {symbol}
        </CookieShape>
      )}
    </Pressable>
  );
}

/** ＋ does the obvious thing for the tab you're on. */
function AddButton() {
  const styles = useStyles();
  const colors = useColors();
  const size = useItemSize();
  const router = useRouter();
  const pathname = usePathname();
  const { date, tab } = useGlobalSearchParams<{ date?: string; tab?: string }>();

  const action = (() => {
    if (pathname.startsWith('/saved')) {
      return tab === 'recipes'
        ? { label: 'Import a recipe', run: () => router.push('/import-recipe') }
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
      style={({ pressed }) => pressed && styles.pressed}>
      <CookieShape kind="burst" size={size} color={colors.accentSoft}>
        <Icon name="add" size={26} />
      </CookieShape>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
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
    maxWidth: 390,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: BAR_HEIGHT,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.accentFill,
  },
  label: { flexShrink: 1 },
  pressed: {
    opacity: 0.6,
  },
}));
