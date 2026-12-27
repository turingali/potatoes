import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/constants/theme';
import { showTabBar, tabBarHidden, useKeepTabBarForScreenReaders } from '@/lib/hide-on-scroll';
import { mealTypeForTime, toDayParam } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

/** Height of the floating bar itself (track padding + 44pt targets). */
const BAR_HEIGHT = 52;
const ITEM_SIZE = 44;
/** One spring for every moving part, so the pill, the track and the labels settle together. */
const spring = LinearTransition.springify().damping(22).stiffness(260).mass(0.8);

function useBarBottom() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, spacing.md) + spacing.sm;
}

/** Bottom padding a scrolling tab screen needs so its last row clears the floating bar. */
export function useTabBarSpace() {
  return useBarBottom() + BAR_HEIGHT + spacing.xl;
}

/**
 * Floating bar: a segmented track of tabs (shadcn's tabs list) ending in a round ＋ for the
 * current tab's main action. Scrolling down hides it; scrolling up, or going to another screen, tab
 * or day, brings it back. Receives TabList's props via `asChild`; children are the triggers.
 */
export function TabBar({ children }: { children?: ReactNode }) {
  const styles = useStyles();
  const bottom = useBarBottom();
  const pathname = usePathname();
  const { date, tab } = useGlobalSearchParams<{ date?: string; tab?: string }>();
  useKeepTabBarForScreenReaders();
  useEffect(showTabBar, [pathname, date, tab]);

  // Far enough down to clear the screen, shadow included.
  const away = bottom + BAR_HEIGHT + spacing.xl;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: tabBarHidden.get() * away }] }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { bottom }, slide]}>
      <Animated.View layout={spring} style={[styles.track, styles.raised]}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {children}
        </View>
        <View style={styles.separator} />
        <AddButton />
      </Animated.View>
    </Animated.View>
  );
}

type TabButtonProps = TabTriggerSlotProps & { icon: IconName; label: string };

/**
 * Active tab: an ink pill with icon and label. Inactive: icon only, and it gives up width first
 * so the bar keeps its side margins on narrow phones.
 */
export function TabButton({
  icon,
  label,
  accessibilityLabel = label,
  isFocused,
  style: _style,
  ref: _ref,
  ...props
}: TabButtonProps) {
  const styles = useStyles();
  return (
    // The animated wrapper owns size and fill, so the pill springs between tabs.
    <Animated.View layout={spring} style={[styles.item, isFocused ? styles.itemActive : styles.itemInactive]}>
      <Pressable
        {...props}
        accessibilityRole="tab"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected: !!isFocused }}
        style={({ pressed }) => [
          styles.itemInner,
          isFocused ? styles.itemInnerActive : pressed && styles.itemPressed,
        ]}>
        <Icon name={icon} size={20} color={isFocused ? 'onAccent' : 'textSecondary'} />
        {isFocused ? (
          <Animated.View entering={FadeIn.duration(180).delay(60)} exiting={FadeOut.duration(80)}>
            <AppText variant="label" color="onAccent" numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {label}
            </AppText>
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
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
        ? { label: 'Import a recipe', run: () => router.push('/import-recipe') }
        : { label: 'Create saved meal', run: () => router.push('/saved-meal') };
    }
    if (pathname.startsWith('/tavern')) {
      return { label: 'Post a dish', run: () => router.push('/post-dish') };
    }
    if (pathname.startsWith('/supplements')) {
      return { label: 'Add supplement', run: () => router.push('/supplement') };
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
      <Icon name="add" size={22} color="onAccent" />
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
    alignItems: 'center',
    gap: spacing.sm,
  },
  track: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: BAR_HEIGHT,
    padding: (BAR_HEIGHT - ITEM_SIZE) / 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tabs: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  separator: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    marginHorizontal: spacing.xs,
    backgroundColor: colors.border,
  },
  // shadcn's shadow-md: soft and low, just enough to lift the bar off the content.
  raised: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  item: {
    height: ITEM_SIZE,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  itemActive: {
    flexShrink: 0,
    backgroundColor: colors.text,
  },
  itemInactive: {
    flexShrink: 1,
    width: ITEM_SIZE,
  },
  itemInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: ITEM_SIZE,
  },
  itemInnerActive: {
    paddingLeft: 14,
    paddingRight: spacing.lg,
  },
  itemPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  add: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPressed: {
    backgroundColor: colors.accentPressed,
  },
}));
