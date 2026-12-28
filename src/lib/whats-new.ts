import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import type { Story } from '@/components/stories';

/**
 * What the latest update brought. To announce the next one, replace the stories and give it a new
 * `id`: everyone who hasn't opened that id sees "What's new" in place of "Today".
 */
export const NEWS: { id: string; stories: Story[] } = {
  id: '2026-12-write-recipes',
  stories: [
    {
      lines: ['Write down', 'your own'],
      hand: 'recipes!',
      body: 'Go to Saved, then Recipes, and tap +. Write it the way you’d tell a friend, and we’ll sort out the rest.',
      art: require('@/assets/pixel-icons/scroll.png'),
      inset: true,
    },
    {
      lines: ['Then send it', 'to'],
      hand: 'anyone!',
      body: 'Every recipe you write can have its own web page. It opens on any phone, even without Potatoes.',
      art: require('@/assets/pixel-icons/pot.png'),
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
