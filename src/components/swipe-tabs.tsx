import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import type { Segment } from './segmented-control';
import { SwipePages } from './swipe-pages';

export type SwipeTab<K extends string> = Segment<K> & { page: ReactElement };

type Props<K extends string> = {
  tabs: SwipeTab<K>[];
  selected: K;
  /** Called on a tab tap and when a swipe settles on another page. */
  onSelect: (key: K) => void;
  variant: 'pills' | 'headings';
  action: { label: string; onPress: () => void };
};

/**
 * A whole screen of tabs you can tap or swipe between. The tabs stay at the top; each page fills
 * the rest and does its own scrolling.
 */
export function SwipeTabs<K extends string>({ tabs, selected, onSelect, action, variant }: Props<K>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const pills = variant === 'pills';
  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.lg }]}>
      <View style={[styles.bar, !pills && styles.savedBar]}>
        <View style={[styles.tabs, !pills && styles.headings]} accessibilityRole="tablist">
          {tabs.map(({ key, label, count }) => {
            const active = key === selected;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={count == null ? label : `${label}, ${count}`}
                onPress={() => onSelect(key)}
                style={[styles.tab, pills && styles.pill, pills && active && styles.selected]}>
                <AppText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={pills ? [styles.label, active && styles.activeLabel] : active ? styles.heading : styles.subtitle}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <AppText style={[styles.label, styles.actionLabel, !pills && styles.small]}>{action.label}</AppText>
        </Pressable>
      </View>
      <SwipePages index={tabs.findIndex((t) => t.key === selected)} onIndexChange={(i) => onSelect(tabs[i].key)}>
        {tabs.map((t) => t.page)}
      </SwipePages>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 14,
    paddingBottom: spacing.sm,
  },
  savedBar: { paddingBottom: spacing.lg },
  tabs: {
    flex: 1,
    flexDirection: 'row',
  },
  headings: { gap: spacing.md, alignItems: 'baseline' },
  tab: { minHeight: 46, justifyContent: 'center', flexShrink: 1 },
  pill: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 17, borderRadius: 24 },
  selected: { backgroundColor: colors.accentFill },
  activeLabel: { color: colors.onAccent },
  label: { fontFamily: 'RoundedBold', fontSize: 17, lineHeight: 21 },
  heading: { fontFamily: 'RoundedBlack', fontSize: 34, lineHeight: 42, letterSpacing: -1.5 },
  subtitle: { fontFamily: 'RoundedBold', fontSize: 19, lineHeight: 24 },
  action: {
    minHeight: 46,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.text,
    borderRadius: 14,
    justifyContent: 'center',
  },
  actionLabel: { color: colors.background },
  small: { fontSize: 15 },
  pressed: { opacity: 0.7 },
}));
