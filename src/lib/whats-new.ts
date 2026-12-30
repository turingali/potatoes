import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import type { Story } from '@/components/stories';

import { canFindFood } from './food-wall';

/**
 * What the latest update brought. To announce the next one, replace the stories and give it a new
 * `id`: everyone who hasn't opened that id sees "What's new" in place of "Today".
 */
export const NEWS: { id: string; stories: Story[] } = canFindFood
  ? {
      id: '2026-12-food-wall',
      stories: [
        {
          lines: ['Everything', 'you ate'],
          hand: 'on one wall!',
          body: 'Open History and tap Food wall. Potatoes finds the food in your gallery and cuts it out, all on your phone.',
          art: require('@/assets/pixel-icons/feast.png'),
          inset: true,
        },
      ],
    }
  : {
      // Installs that can't look through the gallery.
      id: '2026-12-one-big',
      stories: [
        {
          lines: ['Saved has a', 'new look'],
          hand: 'one big dish!',
          body: 'Tap a small one to bring it up. Tap the big one to open it.',
          art: require('@/assets/pixel-icons/bowl.png'),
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
