import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { StateMessage } from '@/components/state-message';
import { TavernCard } from '@/components/tavern-card';
import { spacing } from '@/constants/theme';
import { useRouter } from '@/lib/navigation';
import { useTavernFeed } from '@/lib/tavern';
import { useColors } from '@/lib/theme';

/** One dish off the board, with its nutrition and what its cook wrote. Read from the board it was opened on. */
export default function DishScreen() {
  const colors = useColors();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { id, who, username } = useLocalSearchParams<{ id: string; who?: string; username?: string }>();
  const feed = useTavernFeed(username ? { username } : { who: who === 'mine' ? 'mine' : 'others' });
  const post = feed.data?.pages.flatMap((p) => p.posts).find((p) => p.id === id);

  // An older dish may be on a page that isn't loaded, so keep looking before saying it's gone.
  const { hasNextPage, isFetching, isError, fetchNextPage } = feed;
  const looking = !post && hasNextPage && !isError;
  useEffect(() => {
    if (looking && !isFetching) void fetchNextPage();
  }, [looking, isFetching, fetchNextPage]);

  // Removing takes a moment; by then they may have gone somewhere else.
  const leave = () => {
    if (navigation.isFocused()) router.back();
  };

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xl,
        paddingBottom: insets.bottom + spacing.xl,
      }}>
      {post ? (
        <TavernCard post={post} onRemoved={leave} />
      ) : feed.isPending || looking ? (
        <ActivityIndicator color={colors.textSecondary} />
      ) : feed.isError ? (
        <StateMessage
          title="Couldn't load this dish"
          description={describeError(feed.error)}
          action={{ label: 'Try again', icon: 'refresh', onPress: () => void feed.refetch() }}
        />
      ) : (
        <StateMessage title="This dish isn’t on the board" description="Its cook may have taken it down." />
      )}
    </ScrollView>
  );
}
