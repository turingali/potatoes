import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';

import { likePost, listCookPosts, listTavern } from '@/api/generated/endpoints';
import type { LikeState, TavernPage, Totals } from '@/api/generated/model';
import { COOKS_KEY, TAVERN_KEY } from '@/lib/query-client';

export type StarTier = 'silver' | 'gold' | 'purple';

export type QualityStar = { tier: StarTier; label: string; reason: string };

export const STAR_PALETTES: Record<StarTier, { s: string; h: string }> = {
  silver: { s: '#9AA5B4', h: '#FFFFFF' },
  gold: { s: '#E8B923', h: '#FFF1B8' },
  purple: { s: '#8E5BD6', h: '#E5D4FF' },
};

/**
 * A dish's quality star, like crop quality in farming games: earned by protein,
 * with purple for a high-protein dish that also brings real fiber.
 */
export function qualityStar(totals: Totals): QualityStar | null {
  const protein = Math.round(totals.proteinG);
  const fiber = Math.round(totals.fiberG);
  if (protein >= 35 && fiber >= 8) {
    return { tier: 'purple', label: 'Purple star', reason: `${protein}g protein and ${fiber}g fiber` };
  }
  if (protein >= 35) return { tier: 'gold', label: 'Gold star', reason: `${protein}g protein` };
  if (protein >= 20) return { tier: 'silver', label: 'Silver star', reason: `${protein}g protein` };
  return null;
}

const PAGE_SIZE = 15;

/** The board, newest pins first; or one cook's pins when `username` is given. */
export function useTavernFeed(username?: string) {
  return useInfiniteQuery({
    queryKey: username ? [...COOKS_KEY, username, 'posts'] : [...TAVERN_KEY],
    queryFn: ({ pageParam }): Promise<TavernPage> => {
      const params = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      return username ? listCookPosts(username, params) : listTavern(params);
    },
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor,
  });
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
      await Promise.all([
        queryClient.cancelQueries({ queryKey: TAVERN_KEY }, { revert: false }),
        queryClient.cancelQueries({ queryKey: COOKS_KEY }, { revert: false }),
      ]);
    },
    onSuccess: (like) => {
      confirmedLikes.set(postId, like);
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

/** Same rules as the server, so mistakes show before saving. */
export function cookNameError(raw: string): string | undefined {
  const name = raw.trim().replace(/^@/, '').toLowerCase();
  if (name.length < 3 || name.length > 20) return 'Cook names are 3 to 20 characters.';
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return 'Use letters, numbers and underscores, starting with a letter.';
  return undefined;
}
