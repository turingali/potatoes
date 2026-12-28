import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import type { Story } from '@/components/stories';

/**
 * What the latest update brought. To announce the next one, replace the stories and give it a new
 * `id`: everyone who hasn't opened that id sees "What's new" in place of "Today".
 */
export const NEWS: { id: string; stories: Story[] } = {
  id: '2026-12-widget',
  stories: [
    {
      lines: ['Your photos,', 'now on your'],
      hand: 'phone!',
      body: 'Hold an empty spot on your home screen, tap Widgets, find potatoes, and drop in your food calendar.',
      art: require('@/assets/pixel-icons/calendar.png'),
      inset: true,
    },
  ],
};

const KEY = 'potatoes.news-seen';

let seen = readSeen();
const listeners = new Set<() => void>();

function readSeen() {
  try {
    return SecureStore.getItem(KEY);
  } catch {
    return null;
  }
}

/** Whether there's an update this phone hasn't opened yet. */
export function useHasNews(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => seen !== NEWS.id,
    () => false,
  );
}

/** Puts "Today" back until the next update. */
export function markNewsSeen() {
  seen = NEWS.id;
  listeners.forEach((l) => l());
  // If it can't be saved, it just shows once more.
  SecureStore.setItemAsync(KEY, NEWS.id).catch(() => {});
}
