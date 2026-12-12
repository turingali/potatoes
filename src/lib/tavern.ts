import { useInfiniteQuery } from '@tanstack/react-query';

import { listCookPosts, listTavern } from '@/api/generated/endpoints';
import type { TavernPage, Totals } from '@/api/generated/model';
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

/** Same rules as the server, so mistakes show before saving. */
export function cookNameError(raw: string): string | undefined {
  const name = raw.trim().replace(/^@/, '').toLowerCase();
  if (name.length < 3 || name.length > 20) return 'Cook names are 3 to 20 characters.';
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return 'Use letters, numbers and underscores, starting with a letter.';
  return undefined;
}
