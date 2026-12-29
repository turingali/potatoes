import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import type { Story } from '@/components/stories';

/**
 * What the latest update brought. To announce the next one, replace the stories and give it a new
 * `id`: everyone who hasn't opened that id sees "What's new" in place of "Today".
 */
export const NEWS: { id: string; stories: Story[] } = {
  id: '2026-12-log-meal',
  stories: [
    {
      lines: ['What did', 'you'],
      hand: 'eat?',
      body: 'Logging a meal now asks one thing at a time. Name the food, type the calories, done.',
      art: require('@/assets/pixel-icons/bowl.png'),
      inset: true,
    },
    {
      lines: ['Swipe for', 'protein and'],
      hand: 'more!',
      body: 'Slide the big number sideways for the rest. Foods you had before come back in one tap.',
      art: require('@/assets/pixel-icons/paneer.png'),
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
