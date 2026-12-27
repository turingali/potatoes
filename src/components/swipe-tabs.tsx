import type { ReactElement } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { SegmentedControl, type Segment } from './segmented-control';
import { SwipePages } from './swipe-pages';

export type SwipeTab<K extends string> = Segment<K> & { page: ReactElement };

type Props<K extends string> = {
  tabs: SwipeTab<K>[];
  selected: K;
  /** Called on a tab tap and when a swipe settles on another page. */
  onSelect: (key: K) => void;
  /** Sits beside the tabs, such as a button. */
  action?: ReactElement;
};

/**
 * A whole screen of tabs you can tap or swipe between. The tabs stay at the top; each page fills
 * the rest and does its own scrolling.
 */
export function SwipeTabs<K extends string>({ tabs, selected, onSelect, action }: Props<K>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.bar}>
        <View style={styles.tabs}>
          <SegmentedControl<K> segments={tabs} selected={selected} onSelect={onSelect} />
        </View>
        {action}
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
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  tabs: {
    flex: 1,
  },
}));
