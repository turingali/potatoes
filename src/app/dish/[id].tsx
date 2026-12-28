import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError } from '@/api/client';
import { StateMessage } from '@/components/state-message';
import { TavernCard } from '@/components/tavern-card';
import { spacing } from '@/constants/theme';
import { useTavernFeed } from '@/lib/tavern';
import { useColors } from '@/lib/theme';

/** One dish off the board, with its nutrition and what its cook wrote. Read from the board it was opened on. */
export default function DishScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, who, username } = useLocalSearchParams<{ id: string; who?: string; username?: string }>();
  const feed = useTavernFeed(username ? { username } : { who: who === 'mine' ? 'mine' : 'others' });
  const post = feed.data?.pages.flatMap((p) => p.posts).find((p) => p.id === id);

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xl,
        paddingBottom: insets.bottom + spacing.xl,
      }}>
      {post ? (
        <TavernCard post={post} onRemoved={() => router.back()} />
      ) : feed.isPending ? (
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
