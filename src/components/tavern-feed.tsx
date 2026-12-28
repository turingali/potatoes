import { useIsFocused, useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { spacing } from '@/constants/theme';
import { useHideTabBarOnScroll } from '@/lib/hide-on-scroll';
import { useTavernFeed, type TavernSource } from '@/lib/tavern';
import { themedStyles, useColors } from '@/lib/theme';

import { MyDishesNote } from './my-dishes-note';
import { PinnedNote, useSwayClock } from './pinned-note';
import { Skeleton } from './skeleton';
import { StateMessage } from './state-message';
import { TavernNote } from './tavern-note';

type Props = {
  source: TavernSource;
  /** Off while it's on a page swiped out of view: it stops moving and refreshing. */
  active?: boolean;
  header?: ReactElement;
  /** Pins the yellow "My dishes" note first. */
  onOpenMine?: () => void;
  empty: { title: string; description: string; action?: { label: string; onPress: () => void } };
  paddingTop?: number;
  paddingBottom?: number;
};

const COLUMN_GAP = 14;
/** New dishes only arrive while the top of the board is in view, so they never push what you're reading. */
const NEAR_TOP = 80;

const time = (post?: TavernPost) => (post ? Date.parse(post.sharedAt) : 0);

/** A board of pinned dishes, two in a row, loading more as you scroll. New ones drop in at the top. */
export function TavernFeed({ source, active = true, header, onOpenMine, empty, paddingTop = 0, paddingBottom = 0 }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const visible = useIsFocused() && active;
  const [nearTop, setNearTop] = useState(true);
  const [pulling, setPulling] = useState(false);
  const live = visible && nearTop;
  const feed = useTavernFeed(source, { live });
  const clock = useSwayClock(visible);
  const { onScroll, ...hideTabBar } = useHideTabBarOnScroll();
  const width = (useWindowDimensions().width - spacing.lg * 2 - COLUMN_GAP) / 2;
  const posts = feed.data?.pages.flatMap((p) => p.posts) ?? [];

  // Dishes newer than the first ones shown here drop in. Scrolling back to one doesn't drop it again.
  const [newestAtStart, setNewestAtStart] = useState<number | null>(null);
  if (newestAtStart === null && feed.data) setNewestAtStart(time(posts[0]));
  const [landed] = useState(() => new Set<string>());

  const notes: (TavernPost | 'mine')[] = onOpenMine ? ['mine', ...posts] : posts;

  const refresh = async () => {
    setPulling(true);
    await feed.refetch();
    setPulling(false);
  };

  const open = (post: TavernPost) =>
    router.push({
      pathname: '/dish/[id]',
      params: { id: post.id, ...('username' in source ? { username: source.username } : { who: source.who }) },
    });

  return (
    <FlatList
      {...hideTabBar}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        onScroll(e);
        setNearTop(e.nativeEvent.contentOffset.y < NEAR_TOP);
      }}
      style={styles.board}
      data={notes}
      numColumns={2}
      columnWrapperStyle={styles.pair}
      keyExtractor={(n) => (n === 'mine' ? n : n.id)}
      renderItem={({ item, index }) =>
        item === 'mine' ? (
          <PinnedNote clock={clock} index={index} width={width} yellow>
            <MyDishesNote live={live} onOpen={() => onOpenMine?.()} />
          </PinnedNote>
        ) : (
          <PinnedNote
            clock={clock}
            index={index}
            width={width}
            dropsIn={newestAtStart !== null && time(item) > newestAtStart && !landed.has(item.id)}
            onLanded={() => landed.add(item.id)}>
            <TavernNote
              post={item}
              index={index}
              showCook={'who' in source && source.who === 'others'}
              onOpen={() => open(item)}
            />
          </PinnedNote>
        )
      }
      ListHeaderComponent={header}
      ListHeaderComponentStyle={header ? styles.header : undefined}
      contentContainerStyle={[styles.content, { paddingTop, paddingBottom }]}
      onEndReached={() => {
        if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
      }}
      onEndReachedThreshold={0.6}
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={() => void refresh()} tintColor={colors.textSecondary} />
      }
      ListFooterComponent={
        feed.isFetchingNextPage ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : posts.length ? undefined : feed.isPending ? (
          <View style={styles.pair}>
            <Skeleton width={width} height={230} rounded={5} />
            <Skeleton width={width} height={210} rounded={5} />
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
    marginBottom: spacing.xxl,
  },
  pair: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: COLUMN_GAP,
    marginBottom: 28,
  },
}));
