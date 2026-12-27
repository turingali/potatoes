import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';

import { describeError } from '@/api/client';
import { spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { useTavernFeed, type TavernSource } from '@/lib/tavern';
import { themedStyles, useColors } from '@/lib/theme';

import { Skeleton } from './skeleton';
import { StateMessage } from './state-message';
import { TavernCard } from './tavern-card';

type Props = {
  source: TavernSource;
  header?: ReactElement;
  empty: { title: string; description: string; action?: { label: string; onPress: () => void } };
  paddingTop?: number;
  paddingBottom?: number;
};

/** Dishes on the board, loading more as you scroll. */
export function TavernFeed({ source, header, empty, paddingTop = 0, paddingBottom = 0 }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const feed = useTavernFeed(source);
  const hideTabBar = useHideTabBarOnScroll();
  const posts = feed.data?.pages.flatMap((p) => p.posts) ?? [];

  return (
    <FlatList
      {...hideTabBar}
      style={styles.board}
      data={posts}
      keyExtractor={(p) => p.id}
      renderItem={({ item, index }) => <TavernCard post={item} index={index} showCook={'who' in source && source.who === 'others'} />}
      ListHeaderComponent={header}
      ListHeaderComponentStyle={header ? styles.header : undefined}
      ItemSeparatorComponent={() => <View style={styles.gap} />}
      contentContainerStyle={[styles.content, { paddingTop, paddingBottom }]}
      onEndReached={() => {
        if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
      }}
      onEndReachedThreshold={0.6}
      refreshControl={
        <RefreshControl
          refreshing={feed.isRefetching && !feed.isFetchingNextPage}
          onRefresh={() => void feed.refetch()}
          tintColor={colors.textSecondary}
        />
      }
      ListEmptyComponent={
        feed.isPending ? (
          <View style={styles.loading}>
            <Skeleton height={260} rounded={12} />
            <Skeleton height={180} rounded={12} />
          </View>
        ) : feed.isError ? (
          <StateMessage
            title="Couldn't load the board"
            description={describeError(feed.error)}
            action={{ label: 'Try again', icon: 'refresh', onPress: () => void feed.refetch() }}
          />
        ) : (
          <StateMessage
            title={empty.title}
            description={empty.description}
            action={empty.action ? { ...empty.action, icon: 'add' } : undefined}
          />
        )
      }
      ListFooterComponent={
        feed.isFetchingNextPage ? <ActivityIndicator style={styles.more} color={colors.textSecondary} /> : undefined
      }
    />
  );
}

const useStyles = themedStyles((colors) => ({
  board: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
  },
  header: {
    marginBottom: spacing.xl,
  },
  gap: {
    height: spacing.xl,
  },
  loading: {
    gap: spacing.xl,
  },
  more: {
    marginTop: spacing.lg,
  },
}));
