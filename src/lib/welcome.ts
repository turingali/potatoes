import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import { track } from '@/lib/analytics';
import { markNewsSeen } from '@/lib/whats-new';

const KEY = 'potatoes.welcomed';

/** Whether this phone has been through the welcome stories. Undefined until it's read. */
let welcomed: boolean | undefined;
const listeners = new Set<() => void>();

function set(value: boolean) {
  welcomed = value;
  listeners.forEach((l) => l());
}

SecureStore.getItemAsync(KEY).then(
  (value) => set(value === '1'),
  () => set(false),
);

export function useWelcomed(): boolean | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => welcomed,
    () => undefined,
  );
}

/** Moves on to sign-in, and doesn't show the stories on this phone again. */
export function finishWelcome({ skipped }: { skipped: boolean }) {
  track('welcome_finished', { skipped });
  set(true);
  // Nothing is news to someone who just arrived.
  markNewsSeen();
  // If it can't be saved, the stories just show once more.
  SecureStore.setItemAsync(KEY, '1').catch(() => {});
}
