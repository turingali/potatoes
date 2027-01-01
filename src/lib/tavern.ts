import { infiniteQueryOptions, useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { deleteMeal, getGetMealQueryKey, likePost, listCookPosts, listTavern, shareMeal } from '@/api/generated/endpoints';
import type { LikeState, TavernPage, TavernPost, Totals } from '@/api/generated/model';
import { track } from '@/lib/analytics';
import { MEAL_TYPE_LABELS, type MealType } from '@/lib/meals';
import { dropPhotoUpload } from '@/lib/photo-uploads';
import { COOKS_KEY, MEALS_LIST_KEY, TAVERN_KEY } from '@/lib/query-client';

export type StarTier = 'silver' | 'gold' | 'top';

export type QualityStar = { tier: StarTier; label: string; reason: string };

/**
 * A dish's quality star, like crop quality in farming games: earned by protein,
 * with the top star for a high-protein dish that also brings real fiber.
 */
export function qualityStar(totals: Totals): QualityStar | null {
  const protein = Math.round(totals.proteinG);
  const fiber = Math.round(totals.fiberG);
  if (protein >= 35 && fiber >= 8) {
    return { tier: 'top', label: 'Top star', reason: `${protein}g protein and ${fiber}g fiber` };
  }
  if (protein >= 35) return { tier: 'gold', label: 'Gold star', reason: `${protein}g protein` };
  if (protein >= 20) return { tier: 'silver', label: 'Silver star', reason: `${protein}g protein` };
  return null;
}

/** The line under a dish's name: what its cook wrote, or for a logged meal, the meal and its foods. */
export function aboutPost(post: TavernPost): string {
  if (post.tavernOnly) return post.description ?? '';
  const madeOf = post.items.map((i) => i.name).join(', ');
  return `${MEAL_TYPE_LABELS[post.mealType as MealType]}${madeOf && madeOf !== post.name ? ` · ${madeOf}` : ''}`;
}

export function hasMacros(t: Totals): boolean {
  return t.proteinG > 0 || t.carbsG > 0 || t.fatG > 0 || t.fiberG > 0;
}

const PAGE_SIZE = 15;

/** Whose dishes to show: one cook's, your own, or everyone else's. */
export type TavernSource = { username: string } | { who: 'mine' | 'others' };

/** How often an open board looks for new dishes and likes. */
const LIVE_MS = 20_000;

/** Dishes on the board, newest first. */
function tavernFeed(source: TavernSource) {
  return infiniteQueryOptions({
    queryKey: 'username' in source ? [...COOKS_KEY, source.username, 'posts'] : [...TAVERN_KEY, source.who],
    queryFn: ({ pageParam }): Promise<TavernPage> => {
      const params = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      return 'username' in source
        ? listCookPosts(source.username, params)
        : listTavern({ ...params, who: source.who });
    },
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** A live feed keeps itself up to date, less often the more pages are loaded. */
export function useTavernFeed(source: TavernSource, { live = false } = {}) {
  return useInfiniteQuery({
    ...tavernFeed(source),
    refetchInterval: (query) => (live ? LIVE_MS * Math.max(1, query.state.data?.pages.length ?? 0) : false),
  });
}

/** Which dish, and the board it was opened from. */
export type DishParams = { id: string; who?: string; username?: string };

/** One dish, read from the board it was opened on. */
export function useBoardDish({ id, who, username }: DishParams) {
  const feed = useTavernFeed(username ? { username } : { who: who === 'mine' ? 'mine' : 'others' });
  const post = feed.data?.pages.flatMap((p) => p.posts).find((p) => p.id === id);

  // An older dish may be on a page that isn't loaded, so keep looking before saying it's gone.
  const { hasNextPage, isFetching, isError, fetchNextPage } = feed;
  const looking = !post && hasNextPage && !isError;
  useEffect(() => {
    if (looking && !isFetching) void fetchNextPage();
  }, [looking, isFetching, fetchNextPage]);

  return { feed, post, looking };
}

/** Loads the board while you're still on another tab, so it's there when you open it. */
export function usePreloadTavern() {
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.prefetchInfiniteQuery(tavernFeed({ who: 'others' }));
    void queryClient.prefetchInfiniteQuery(tavernFeed({ who: 'mine' }));
  }, [queryClient]);
}

/** Sets a post's like state wherever it's cached: the board and its cook's profile. */
function setLikeState(queryClient: QueryClient, postId: string, like: LikeState) {
  for (const key of [TAVERN_KEY, COOKS_KEY]) {
    queryClient.setQueriesData<InfiniteData<TavernPage>>({ queryKey: key }, (data) =>
      data?.pages
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              posts: page.posts.map((p) => (p.id === postId ? { ...p, ...like } : p)),
            })),
          }
        : data,
    );
  }
}

/** Drops refreshes already under way, so they can't undo a tap. First loads are left to finish. */
function cancelRefreshes(queryClient: QueryClient) {
  return Promise.all(
    [TAVERN_KEY, COOKS_KEY].map((queryKey) =>
      queryClient.cancelQueries({ queryKey, predicate: (q) => q.state.data !== undefined }, { revert: false }),
    ),
  );
}

/** One tap on a heart. Its direction is set when the tap is queued, from the hearts before it. */
type LikeTap = { liked?: boolean };

/** Each post's last like state the server confirmed, kept while its taps are queued. */
const confirmedLikes = new Map<string, LikeState>();

/**
 * Taps on one post's heart. Each tap flips the heart at once, judged from the taps before it
 * rather than the last render, so quick taps alternate. Taps reach the server in order, and only
 * the last one's answer replaces the heart, so a slow earlier reply can't undo a later tap. If the
 * last tap fails, the heart goes back to the last state the server confirmed, even offline.
 * Call `mutate({})` for each tap.
 */
export function useLikePost(postId: string) {
  const queryClient = useQueryClient();
  const mutationKey = ['likePost', postId];
  // isMutating counts this mutation too while its callbacks run.
  const isLastTap = () => queryClient.isMutating({ mutationKey }) <= 1;
  return useMutation({
    mutationKey,
    scope: { id: `likePost:${postId}` },
    mutationFn: (tap: LikeTap) => likePost(postId, { liked: tap.liked ?? true }),
    onMutate: async (tap) => {
      const post = [TAVERN_KEY, COOKS_KEY]
        .flatMap((queryKey) => queryClient.getQueriesData<InfiniteData<TavernPage>>({ queryKey }))
        .flatMap(([, data]) => data?.pages?.flatMap((p) => p.posts) ?? [])
        .find((p) => p.id === postId);
      if (!post) return;
      if (!confirmedLikes.has(postId)) {
        confirmedLikes.set(postId, { liked: post.liked, likeCount: post.likeCount });
      }
      tap.liked = !post.liked;
      setLikeState(queryClient, postId, {
        liked: tap.liked,
        likeCount: Math.max(0, post.likeCount + (tap.liked ? 1 : -1)),
      });
      // Stop refetches that started before the tap from overwriting it.
      await cancelRefreshes(queryClient);
    },
    onSuccess: async (like) => {
      confirmedLikes.set(postId, like);
      if (!isLastTap()) return;
      // A live refresh that began before the server had this tap would put the old heart back.
      await cancelRefreshes(queryClient);
      if (!isLastTap()) return;
      setLikeState(queryClient, postId, like);
      confirmedLikes.delete(postId);
    },
    onError: () => {
      if (!isLastTap()) return;
      const confirmed = confirmedLikes.get(postId);
      if (confirmed) setLikeState(queryClient, postId, confirmed);
      confirmedLikes.delete(postId);
      // Others may have liked it meanwhile; refresh the count when the network allows.
      void queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
      void queryClient.invalidateQueries({ queryKey: COOKS_KEY });
    },
  });
}

/** Takes your own dish off the board. A logged meal is only unpinned. */
export function useRemovePost(post: TavernPost) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (post.tavernOnly) await deleteMeal(post.id);
      else await shareMeal(post.id, { shared: false });
    },
    onSuccess: async () => {
      if (post.tavernOnly) {
        void dropPhotoUpload(post.id);
        track('dish_deleted');
      }
      else track('meal_pinned', { pinned: false });
      await Promise.all(
        [TAVERN_KEY, COOKS_KEY, MEALS_LIST_KEY, getGetMealQueryKey(post.id)].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

/** Same rules as the server, so mistakes show before saving. */
export function cookNameError(raw: string): string | undefined {
  const name = raw.trim().replace(/^@/, '').toLowerCase();
  if (name.length < 3 || name.length > 20) return 'Cook names are 3 to 20 characters.';
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return 'Use letters, numbers and underscores, starting with a letter.';
  return undefined;
}
