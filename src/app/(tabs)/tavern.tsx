import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { SegmentedControl } from '@/components/segmented-control';
import { SwipePages } from '@/components/swipe-pages';
import { useTabBarSpace } from '@/components/tab-bar';
import { TavernFeed } from '@/components/tavern-feed';
import { colors, spacing } from '@/constants/theme';

type TavernTab = 'cooks' | 'you';
const TABS: { key: TavernTab; label: string }[] = [
  { key: 'cooks', label: 'Other cooks' },
  { key: 'you', label: 'You' },
];

/** Everyone else's dishes and your own, side by side. The tab lives in the URL (?tab=you). */
export default function TavernScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const selected: TavernTab = tab === 'you' ? 'you' : 'cooks';

  const select = (key: TavernTab) => router.setParams({ tab: key === 'you' ? 'you' : undefined });
  const post = () => router.push('/post-dish');

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.bar}>
        <View style={styles.tabs}>
          <SegmentedControl<TavernTab> segments={TABS} selected={selected} onSelect={select} />
        </View>
        <Button label="Post" icon="add" compact onPress={post} />
      </View>
      <SwipePages index={TABS.findIndex((t) => t.key === selected)} onIndexChange={(i) => select(TABS[i].key)}>
        <TavernFeed
          source={{ who: 'others' }}
          paddingTop={spacing.lg}
          paddingBottom={tabBarSpace}
          empty={{
            title: 'No dishes from others yet',
            description: 'When other cooks post, their dishes show up here.',
          }}
        />
        <TavernFeed
          source={{ who: 'mine' }}
          paddingTop={spacing.lg}
          paddingBottom={tabBarSpace}
          empty={{
            title: 'You haven’t posted yet',
            description: 'Made something good? Show it off.',
            action: { label: 'Post a dish', onPress: post },
          }}
        />
      </SwipePages>
    </View>
  );
}

const styles = StyleSheet.create({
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
});
