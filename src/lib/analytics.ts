import { useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import PostHog from 'posthog-react-native';

import { useSession } from '@/lib/session';

/**
 * Product analytics (PostHog): which screens people use, the main actions, and JS errors.
 * Off unless EXPO_PUBLIC_POSTHOG_KEY is set. Only the user's internal ID is sent:
 * no email, name, photos, meal contents or location.
 */
const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;

export const posthog = key
  ? new PostHog(key, {
      host: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com',
      disabled: __DEV__,
      // No IP-based country/city on events or people.
      disableGeoip: true,
      // Screens are sent by useAnalytics (expo-router), not autocapture.
      captureAppLifecycleEvents: true,
      enableSessionReplay: false,
      errorTracking: { autocapture: { uncaughtExceptions: true, unhandledRejections: true, console: false } },
    })
  : undefined;

type Events = {
  meal_logged: { meal_type: string; items: number; has_photo: boolean };
  meal_relogged: { meal_type: string };
  meal_deleted: Record<string, never>;
  meal_pinned: { pinned: boolean };
  dish_posted: { has_photo: boolean; has_description: boolean; has_nutrition: boolean };
  dish_deleted: Record<string, never>;
  welcome_finished: { skipped: boolean };
  photo_uploaded: { ok: boolean };
  saved_meal_created: { items: number };
  supplement_taken: Record<string, never>;
  cook_name_changed: Record<string, never>;
  goals_changed: Record<string, never>;
  wall_shared: { to: 'whatsapp' | 'story' | 'x' | 'gallery' | 'other'; look: string; shape: string };
  card_shared: {
    has_photo: boolean;
    card: 'recipe' | 'print' | 'photo' | 'sticker' | 'day';
    from: 'meal' | 'tavern' | 'recipe';
    to: 'whatsapp' | 'story' | 'x' | 'gallery' | 'other';
  };
  recipe_import_started: { source: 'text' | 'link' | 'share' | 'upload' | 'retry' | 'retry_upload' };
  recipe_imported: { ok: boolean; failure?: string };
  recipe_edited: Record<string, never>;
  recipe_deleted: Record<string, never>;
  recipe_shared: { on: boolean };
  recipe_sent: { to: 'whatsapp' | 'copy' | 'other' };
};

/** Records one product event. Properties are counts and flags only, never user content. */
export function track<E extends keyof Events>(event: E, ...props: Events[E] extends Record<string, never> ? [] : [Events[E]]) {
  posthog?.capture(event, props[0]);
}

/**
 * Mount once inside the router: identifies the signed-in user by ID, resets on sign-out,
 * and sends a screen view per route. Route patterns (cook/[username]) are sent, not real
 * paths, so usernames don't end up in analytics.
 */
export function useAnalytics() {
  const { state } = useSession();
  const userId = state.status === 'signedIn' ? state.user.id : null;
  const segments = useSegments();
  const screen = segments.filter((s) => !s.startsWith('(')).join('/') || 'today';

  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (!posthog) return;
    if (userId) posthog.identify(userId);
    // Only on an actual sign-out, so a signed-out phone keeps one anonymous ID.
    else if (wasSignedIn.current) posthog.reset();
    wasSignedIn.current = !!userId;
  }, [userId]);

  useEffect(() => {
    void posthog?.screen(screen);
  }, [screen]);
}
